import { Presence } from "@convex-dev/presence";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { components } from "../convex/_generated/api";
import type { MutationCtx } from "../convex/_generated/server";
import { unsupportedRelationship, unsupportedTable } from "../shared/lib/errors/domain";
import { ExternalComponentFailed } from "../shared/lib/errors/infrastructure";
import { Id } from "./_generated/id";
import tableNames from "./_generated/tableNames";
import idempotencyKeysTable from "./_generated/tables/idempotencyKeys";
import matchesTable from "./_generated/tables/matches";
import playerSessionsTable from "./_generated/tables/playerSessions";
import playersTable from "./_generated/tables/players";
import roundEventsTable from "./_generated/tables/roundEvents";
import roundPlayerStatesTable from "./_generated/tables/roundPlayerStates";
import roundsTable from "./_generated/tables/rounds";
import scoreBreakdownsTable from "./_generated/tables/scoreBreakdowns";
import { rateLimiter, type AppRateLimitName } from "./lib/rate_limiter";
import type { DatabaseReader } from "./lib/types";

const presence = new Presence(components.presence);
type AppTableName = (typeof tableNames)[number];

type CleanupDeleted = {
  idempotencyKeys: number;
  scoreBreakdowns: number;
  roundEvents: number;
  roundPlayerStates: number;
  rounds: number;
  playerSessions: number;
  players: number;
  matches: number;
  presenceRooms: number;
  rateLimitKeysReset: number;
};

const appTableNames = new Set<string>(tableNames);
const appTables = {
  idempotencyKeys: idempotencyKeysTable,
  matches: matchesTable,
  playerSessions: playerSessionsTable,
  players: playersTable,
  roundEvents: roundEventsTable,
  roundPlayerStates: roundPlayerStatesTable,
  rounds: roundsTable,
  scoreBreakdowns: scoreBreakdownsTable,
} satisfies { [Name in AppTableName]: { readonly tableName: Name } };
const cleanupTableCounters: Partial<Record<AppTableName, keyof CleanupDeleted>> = {
  idempotencyKeys: "idempotencyKeys",
  scoreBreakdowns: "scoreBreakdowns",
  roundEvents: "roundEvents",
  roundPlayerStates: "roundPlayerStates",
  rounds: "rounds",
  playerSessions: "playerSessions",
  players: "players",
  matches: "matches",
};
const rateLimitKeys: readonly AppRateLimitName[] = [
  "createMatch",
  "joinByCode",
  "joinMatch",
  "startMatch",
];

function isAppTableName(table: string): table is AppTableName {
  return appTableNames.has(table);
}

function documentIds<E>(rows: Effect.Effect<readonly { _id: string }[], E>) {
  return rows.pipe(Effect.map((docs) => docs.map((doc) => doc._id)));
}

export function listMatchIds(reader: DatabaseReader): Effect.Effect<readonly string[], unknown> {
  return documentIds(reader.table(matchesTable).index("by_creation_time").collect());
}

export function listSessionIds(reader: DatabaseReader): Effect.Effect<readonly string[], unknown> {
  return reader
    .table(playerSessionsTable)
    .index("by_creation_time")
    .collect()
    .pipe(Effect.map((sessions) => sessions.map((session) => session.sessionId)));
}

export function resolveDependents(
  reader: DatabaseReader,
  args: {
    sourceTable: string;
    parentTable: string;
    parentId: string;
  },
): Effect.Effect<readonly string[], unknown> {
  const resolver = dependentResolvers[`${args.sourceTable}:${args.parentTable}`];
  return resolver ? resolver(reader, args.parentId) : unsupportedRelationship();
}

function deleteAllFromTable(reader: DatabaseReader, db: MutationCtx["db"], table: AppTableName) {
  return Effect.gen(function* () {
    console.log(`Removing all documents from table ${table}`);
    const docs = yield* reader.table(appTables[table]).index("by_creation_time").collect();
    for (const doc of docs) {
      yield* Effect.promise(() => db.delete(table, doc._id));
    }
    return docs.length;
  });
}

export function deleteDocument(
  reader: DatabaseReader,
  db: MutationCtx["db"],
  args: {
    table: string;
    id?: string;
  },
): Effect.Effect<number, unknown> {
  return Effect.gen(function* () {
    const { table, id } = args;
    if (!isAppTableName(table)) {
      return yield* unsupportedTable({ table, id: id ?? "" });
    }

    if (id === undefined) {
      return yield* deleteAllFromTable(reader, db, table);
    }

    console.log(`Removing document from table ${table} with id ${id}`);
    const documentId = Schema.decodeUnknownSync(Id(table))(id);
    yield* Effect.promise(() => db.delete(table, documentId));
    return 1;
  });
}

export function removePresenceRoom(ctx: MutationCtx, args: { matchId: string }) {
  return Effect.tryPromise({
    try: () => presence.removeRoom(ctx, args.matchId),
    catch: (cause) => new ExternalComponentFailed({ component: "presence", cause }),
  });
}

export function resetRateLimit(
  ctx: MutationCtx,
  args: {
    sessionId: string;
    key: AppRateLimitName;
  },
) {
  return Effect.tryPromise({
    try: () => rateLimiter.reset(ctx, args.key, { key: args.sessionId }),
    catch: (cause) => new ExternalComponentFailed({ component: "rateLimiter", cause }),
  });
}

export interface AdminCleanupDeps {
  readonly listSessionIds: Effect.Effect<readonly string[], unknown>;
  readonly listMatchIds: Effect.Effect<readonly string[], unknown>;
  readonly deleteAllFromTable: (table: string) => Effect.Effect<number, ExternalComponentFailed>;
  readonly removePresenceRoom: (matchId: string) => Effect.Effect<void, ExternalComponentFailed>;
  readonly resetRateLimit: (
    sessionId: string,
    key: AppRateLimitName,
  ) => Effect.Effect<void, ExternalComponentFailed>;
}

function initialCleanupDeleted(): CleanupDeleted {
  return {
    idempotencyKeys: 0,
    scoreBreakdowns: 0,
    roundEvents: 0,
    roundPlayerStates: 0,
    rounds: 0,
    playerSessions: 0,
    players: 0,
    matches: 0,
    presenceRooms: 0,
    rateLimitKeysReset: 0,
  };
}

function removePresenceRooms(deps: AdminCleanupDeps, matchIds: readonly string[]) {
  return Effect.gen(function* () {
    for (const matchId of matchIds) {
      yield* deps.removePresenceRoom(matchId);
    }
    return matchIds.length;
  });
}

function deleteAppTables(deps: AdminCleanupDeps, deleted: CleanupDeleted) {
  return Effect.gen(function* () {
    for (const table of tableNames) {
      console.log(`Removing document from table ${table}`);
      const count = yield* deps.deleteAllFromTable(table);
      const counter = cleanupTableCounters[table];
      if (counter) {
        deleted[counter] += count;
      }
    }
  });
}

function resetSessionRateLimits(deps: AdminCleanupDeps, sessionIds: readonly string[]) {
  return Effect.gen(function* () {
    for (const sessionId of sessionIds) {
      for (const key of rateLimitKeys) {
        yield* deps.resetRateLimit(sessionId, key);
      }
    }
    return sessionIds.length * rateLimitKeys.length;
  });
}

export function runClearAllAppData(deps: AdminCleanupDeps): Effect.Effect<
  {
    deleted: {
      idempotencyKeys: number;
      scoreBreakdowns: number;
      roundEvents: number;
      roundPlayerStates: number;
      rounds: number;
      playerSessions: number;
      players: number;
      matches: number;
      presenceRooms: number;
      rateLimitKeysReset: number;
    };
  },
  unknown
> {
  return Effect.gen(function* () {
    const sessionIds = yield* deps.listSessionIds;
    const deleted = initialCleanupDeleted();

    const matchIds = yield* deps.listMatchIds;
    deleted.presenceRooms = yield* removePresenceRooms(deps, matchIds);
    yield* deleteAppTables(deps, deleted);
    deleted.rateLimitKeysReset = yield* resetSessionRateLimits(deps, sessionIds);

    return {
      deleted,
    };
  });
}

const decodeMatchId = Schema.decodeUnknownSync(Id("matches"));
const decodePlayerId = Schema.decodeUnknownSync(Id("players"));
const decodeRoundId = Schema.decodeUnknownSync(Id("rounds"));

const dependentResolvers: Record<
  string,
  (reader: DatabaseReader, parentId: string) => Effect.Effect<readonly string[], unknown>
> = {
  "players:matches": (reader, parentId) =>
    documentIds(
      reader
        .table(playersTable)
        .index("by_match", (query) => query.eq("matchId", decodeMatchId(parentId)))
        .collect(),
    ),
  "rounds:matches": (reader, parentId) =>
    documentIds(
      reader
        .table(roundsTable)
        .index("by_match", (query) => query.eq("matchId", decodeMatchId(parentId)))
        .collect(),
    ),
  "playerSessions:players": (reader, parentId) =>
    documentIds(
      reader
        .table(playerSessionsTable)
        .index("by_player_id", (query) => query.eq("playerId", decodePlayerId(parentId)))
        .collect(),
    ),
  "roundPlayerStates:rounds": (reader, parentId) =>
    documentIds(
      reader
        .table(roundPlayerStatesTable)
        .index("by_round", (query) => query.eq("roundId", decodeRoundId(parentId)))
        .collect(),
    ),
  "roundEvents:rounds": (reader, parentId) =>
    documentIds(
      reader
        .table(roundEventsTable)
        .index("by_round", (query) => query.eq("roundId", decodeRoundId(parentId)))
        .collect(),
    ),
  "scoreBreakdowns:rounds": (reader, parentId) =>
    documentIds(
      reader
        .table(scoreBreakdownsTable)
        .index("by_round", (query) => query.eq("roundId", decodeRoundId(parentId)))
        .collect(),
    ),
};
