import { createHash } from "node:crypto";

import { Cause, Effect, Exit, Layer, Random as EffectRandom } from "effect";

import type { MutationCtx } from "@/convex/_generated/server";
import type { GameCommand } from "@/game/application/game-command";
import { runGameCommandProgram } from "@/game/application/run-command";
import {
  AppClock,
  CommandResultStore,
  IdempotencyStore,
  MatchAggregateStore,
  MatchSnapshotStore,
} from "@/game/application/services";
import { saveCommandResult } from "@/game/infrastructure/save-command-result";
import {
  deserializePlayerRoundState,
  deserializeRoundRuntime,
} from "@/game/infrastructure/serializers";
import type { Card } from "@/game/logic/card-types";
import { AnalyticsSink } from "@/shared/analytics/service";

import { createMemoryDatabase, type MemoryDatabase } from "./memory-database";
import { seededRandom, type Random } from "./random";

export type SeededStep = {
  command: string;
  outcome: string;
  events: string[];
  digest: string;
};

export type SeededMatch = {
  seed: number;
  status: string;
  rounds: number;
  steps: SeededStep[];
};

const NOW = 1_700_000_000_000;
const MAX_STEPS = 400;

function deckCards(maxNumber: number): Card[] {
  const cards: Card[] = [{ id: "n-0", type: "number", label: "0", numberValue: 0 }];
  for (let value = 1; value <= maxNumber; value += 1) {
    for (let copy = 0; copy < value; copy += 1) {
      cards.push({
        id: `n-${value}-${copy}`,
        type: "number",
        label: String(value),
        numberValue: value,
      });
    }
  }
  for (let value = 2; value <= maxNumber - 2; value += 2) {
    cards.push({ id: `m-${value}`, type: "modifier", label: `+${value}`, modifierValue: value });
  }
  cards.push({ id: "m-x2", type: "modifier", label: "x2", modifierValue: "x2" });
  return cards;
}

function actionCards(copies: number): Card[] {
  return (["flip_three", "freeze", "second_chance"] as const).flatMap((actionKind) =>
    Array.from({ length: copies }, (_, copy) => ({
      id: `a-${actionKind}-${copy}`,
      type: "action" as const,
      label: actionKind,
      actionKind,
    })),
  );
}

function stackedDeck(random: Random, maxNumber: number) {
  const copies = random.pick([3, 3, 8, 30]);
  const deck = random.shuffle([...deckCards(maxNumber), ...actionCards(copies)]);
  return random.chance(0.15) ? deck.slice(0, random.below(14)) : deck;
}

function setupMatch(database: MemoryDatabase, random: Random) {
  const playerCount = random.chance(0.05) ? 1 : 2 + random.below(6);
  const settings = {
    targetScore: random.pick([30, 60, 120, 200]),
    maxNumberCardValue: random.pick([12, 14, 16, 20]),
  };
  database.rows("players").push(
    ...Array.from({ length: playerCount }, (_, seatIndex) => ({
      _id: `p${seatIndex}`,
      matchId: "match",
      seatIndex,
      totalScore: 0,
      hasWon: false,
    })),
  );
  database.rows("matches").push({
    _id: "match",
    status: "setup",
    version: 0,
    hostPlayerId: "p0",
    currentRoundNumber: 0,
    dealerSeat: 0,
    ...(random.chance(0.1) ? { targetScore: settings.targetScore } : settings),
  });
}

function latestRound(database: MemoryDatabase) {
  return database.rows("rounds").at(-1) ?? null;
}

function loadAggregate(database: MemoryDatabase, viewerPlayerId: string) {
  const match = structuredClone(database.rows("matches")[0]!);
  const players = structuredClone(database.rows("players"));
  const round = structuredClone(latestRound(database));
  const states = round
    ? database.rows("roundPlayerStates").filter((row) => row.roundId === round._id)
    : [];
  return {
    match,
    players,
    playerIdMap: new Map(players.map((player) => [player._id, player._id])),
    viewerPlayerId: players.some((player) => player._id === viewerPlayerId) ? viewerPlayerId : null,
    latestRound: round,
    roundRuntime: round ? deserializeRoundRuntime(round as never) : null,
    roundPlayerStateDocs: states,
    playerStates: Object.fromEntries(
      states.map((state) => [
        state.playerId,
        deserializePlayerRoundState(structuredClone(state) as never),
      ]),
    ),
  };
}

function memoryLayer(database: MemoryDatabase, viewerPlayerId: string) {
  return Layer.mergeAll(
    Layer.succeed(MatchAggregateStore, {
      load: () => Effect.sync(() => loadAggregate(database, viewerPlayerId) as never),
    }),
    Layer.succeed(CommandResultStore, {
      save: (input) =>
        Effect.promise(() =>
          saveCommandResult({ db: database.db } as unknown as MutationCtx, input),
        ).pipe(Effect.asVoid),
    }),
    Layer.succeed(MatchSnapshotStore, {
      buildLatest: () =>
        Effect.succeed({ matchId: "match", settings: {}, players: [], status: "setup" } as never),
    }),
    Layer.succeed(IdempotencyStore, {
      get: () => Effect.succeed(null),
      put: () => Effect.void,
    }),
    Layer.succeed(AnalyticsSink, {
      capture: () => Effect.void,
      captureMany: () => Effect.void,
    }),
    Layer.succeed(AppClock, { nowMillis: Effect.succeed(NOW) }),
  );
}

type Move = { viewer: string; command: DistributiveOmit<GameCommand, "idempotencyKey"> };
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

function chooseMove(database: MemoryDatabase, random: Random): Move {
  const match = database.rows("matches")[0]!;
  const round = latestRound(database) as Record<string, any> | null;
  const playerIds = database.rows("players").map((player) => player._id);
  const maxNumber = (match.maxNumberCardValue as number | undefined) ?? 12;
  const expectedVersion = (match.version as number) - (random.chance(0.01) ? 1 : 0);
  const deterministicStart = { roundSeed: { drawPile: stackedDeck(random, maxNumber) } };
  const start: Move["command"] = {
    type: match.status === "setup" ? "START_MATCH" : "START_NEXT_ROUND",
    expectedVersion,
    ...(random.chance(0.6) ? {} : { deterministicStart }),
  };

  if (random.chance(0.08)) {
    return {
      viewer: random.pick([...playerIds, "stranger"]),
      command: random.pick<Move["command"]>([
        { type: "TAKE_TURN", action: "hit", expectedVersion },
        { type: "TAKE_TURN", action: "stay", expectedVersion },
        {
          type: "RESOLVE_ACTION",
          targetPlayerId: random.pick([...playerIds, "stranger"]),
          expectedVersion,
        },
        { type: "START_MATCH", deterministicStart, expectedVersion },
        start,
      ]),
    };
  }
  if (!round || round.phase === "completed") {
    return { viewer: "p0", command: start };
  }
  if (round.pendingAction) {
    return {
      viewer: round.pendingAction.sourcePlayerId,
      command: {
        type: "RESOLVE_ACTION",
        targetPlayerId: random.chance(0.05)
          ? random.pick(playerIds)
          : random.pick(round.pendingAction.eligibleTargetIds as string[]),
        expectedVersion,
      },
    };
  }
  const mustHit = round.pendingFlip3 && random.chance(0.95);
  return {
    viewer: round.activePlayerId ?? "p0",
    command: {
      type: "TAKE_TURN",
      action: mustHit || random.chance(0.75) ? "hit" : "stay",
      expectedVersion,
    },
  };
}

function maybeSeatLatePlayer(database: MemoryDatabase, random: Random) {
  const players = database.rows("players");
  if (players.length >= 9 || !random.chance(players.length === 1 ? 0.3 : 0.01)) return;
  players.push({
    _id: `p${players.length}`,
    matchId: "match",
    seatIndex: players.length,
    totalScore: 0,
    hasWon: false,
  });
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  return `{${Object.entries(value)
    .filter(([, entry]) => entry !== undefined)
    .toSorted(([left], [right]) => (left < right ? -1 : 1))
    .map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`)
    .join(",")}}`;
}

function digest(value: unknown) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex").slice(0, 16);
}

function describeCommand({ viewer, command }: Move) {
  switch (command.type) {
    case "TAKE_TURN":
      return `${viewer} ${command.action}`;
    case "RESOLVE_ACTION":
      return `${viewer} resolves on ${command.targetPlayerId}`;
    case "START_MATCH":
      return `${viewer} starts match`;
    case "START_NEXT_ROUND":
      return `${viewer} starts next round`;
  }
}

export async function playSeededMatch(
  seed: number,
  observe?: (step: SeededStep, database: MemoryDatabase) => void,
): Promise<SeededMatch> {
  const random = seededRandom(seed);
  const database = createMemoryDatabase();
  setupMatch(database, random);
  const steps: SeededStep[] = [];

  const isOver = () =>
    database.rows("matches")[0]!.status === "completed" ||
    steps.filter((step) => step.outcome === "DeckExhausted").length === 3;

  while (steps.length < MAX_STEPS && !isOver()) {
    maybeSeatLatePlayer(database, random);
    const move = chooseMove(database, random);
    const entropy = seededRandom(seed * MAX_STEPS + steps.length);
    const eventsBefore = database.rows("roundEvents").length;
    const exit = await Effect.runPromiseExit(
      runGameCommandProgram({
        matchId: "match" as never,
        sessionId: "session" as never,
        command: { ...move.command, idempotencyKey: `step-${steps.length}` },
      }).pipe(
        Effect.provide(memoryLayer(database, move.viewer)),
        Effect.provideService(EffectRandom.Random, {
          nextIntUnsafe: () => entropy.below(2 ** 32),
          nextDoubleUnsafe: entropy.next,
        }),
      ),
    );
    const failure = Exit.isFailure(exit) ? (Cause.squash(exit.cause) as { _tag?: string }) : null;
    if (failure && !failure._tag) throw failure;
    const step = {
      command: describeCommand(move),
      outcome: failure?._tag ?? "accepted",
      events: database
        .rows("roundEvents")
        .slice(eventsBefore)
        .map((event) => String(event.eventType)),
      digest: digest(database.dump()),
    };
    steps.push(step);
    observe?.(step, database);
  }

  return {
    seed,
    status: String(database.rows("matches")[0]!.status),
    rounds: database.rows("rounds").length,
    steps,
  };
}
