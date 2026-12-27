import * as Effect from "effect/Effect";
import * as Random from "effect/Random";
import * as Schema from "effect/Schema";
import { APP_ERROR_WIRE_CODE } from "../../shared/lib/errors/app-error-wire-code";
import { AppErrorSchema, type AppError } from "../../shared/lib/errors/domain";
import { callEngine } from "../logic/wasm-module";
import { MatchState } from "../logic/match-state";
import { MatchSnapshot, Rejection } from "../logic/match-snapshot";
import { Lobby } from "../protocol/match-http";
import type { MatchRequest, MatchOutcome } from "../protocol/match-protocol";

export type NewMatch = {
  matchId: string;
  lobbyCode: string;
  sessionId: string;
  hostName: string;
  hostColorId?: string;
};

export function playerForSession(state: MatchState, sessionId: string) {
  return state.players.find((player) => player.sessionId === sessionId) ?? null;
}

const Reply = Schema.Struct({
  sessionId: Schema.String,
  id: Schema.String,
  version: Schema.Number,
  expiresAt: Schema.Number,
});
export const StoredRoom = Schema.Struct({ match: MatchState, replies: Schema.Array(Reply) });
export type StoredRoom = (typeof StoredRoom)["Type"];
const decodeKnown = Schema.decodeUnknownSync(
  Schema.Struct({ known: Schema.Struct({ found: Schema.Boolean }) }),
);
const decodeLobby = Schema.decodeUnknownSync(
  Schema.Struct({ lookup: Schema.Struct({ lobby: Schema.NullOr(Lobby) }) }),
);
const decodeCode = Schema.decodeUnknownSync(
  Schema.Struct({ generated: Schema.Struct({ code: Schema.String }) }),
);
const decodeChange = Schema.decodeUnknownSync(
  Schema.Union([
    Schema.Struct({ changed: Schema.Struct({ state: MatchState, replies: Schema.Array(Reply) }) }),
    Schema.Struct({ replayed: Schema.Struct({ version: Schema.Number }) }),
    Schema.Struct({ rejected: Schema.Struct({ reason: Rejection, minPlayers: Schema.Number }) }),
  ]),
);
const decodeView = Schema.decodeUnknownSync(
  Schema.Struct({ view: Schema.Struct({ snapshot: MatchSnapshot }) }),
);
const decodeError = Schema.decodeUnknownSync(AppErrorSchema);
const randomWord = Random.nextIntBetween(0, 0xffff_ffff);

function change(input: unknown, details: Record<string, unknown>) {
  return Effect.gen(function* () {
    const result = decodeChange(callEngine(input));
    if (!("rejected" in result)) return result;
    const { reason, minPlayers } = result.rejected;
    return yield* Effect.fail(
      decodeError({ _tag: reason, minPlayers, message: APP_ERROR_WIRE_CODE[reason], ...details }),
    );
  });
}

function changedState(result: ReturnType<typeof decodeChange>) {
  if (!("changed" in result)) throw new Error("Unexpected replay without a request id");
  return result.changed.state;
}

export function generateLobbyCode() {
  const random = crypto.getRandomValues(new Uint32Array(1))[0];
  return decodeCode(callEngine({ code: { random } })).generated.code;
}

export function lobbyFor(state: MatchState) {
  return decodeLobby(callEngine({ lobby: { state } })).lookup.lobby;
}

export function hasReply(room: StoredRoom | null, session: string, id: string, now: number) {
  return (
    room !== null &&
    decodeKnown(callEngine({ earlier: { replies: room.replies, session, id, now } })).known.found
  );
}

export function createMatch(match: NewMatch): Effect.Effect<MatchState, AppError> {
  return change(
    { create: { input: { ...match, hostName: match.hostName.trim() } } },
    { colorId: match.hostColorId },
  ).pipe(Effect.map(changedState));
}

function attempt(
  state: MatchState,
  session: string,
  input: MatchRequest,
  delivery?: { id: string; now: number; replies: StoredRoom["replies"]; allowStacked: boolean },
) {
  return Effect.gen(function* () {
    const request =
      input.type === "JOIN" ? { ...input, playerName: input.playerName.trim() } : input;
    const keys =
      request.type === "JOIN"
        ? [
            ...state.players.map((p) => p.displayName.toLowerCase()),
            request.playerName.toLowerCase(),
          ]
        : [];
    const seed = yield* Effect.all({ high: randomWord, low: randomWord });
    const details =
      request.type === "JOIN"
        ? { name: request.playerName, colorId: request.playerColorId }
        : { expectedVersion: request.expectedVersion, actualVersion: state.version };
    return yield* change(
      { perform: { state, session, request, keys, seed, delivery } },
      { ...details, matchId: state.matchId },
    );
  });
}

export function performRequest(
  state: MatchState,
  session: string,
  request: MatchRequest,
): Effect.Effect<MatchState, AppError> {
  return attempt(state, session, request).pipe(Effect.map(changedState));
}

export function decideRequest(
  room: StoredRoom,
  session: string,
  request: MatchRequest,
  delivery: { id: string; now: number; allowStacked: boolean },
): { outcome: MatchOutcome; next?: StoredRoom } {
  return Effect.runSync(
    attempt(room.match, session, request, { ...delivery, replies: room.replies }).pipe(
      Effect.match({
        onFailure: (rejected) => ({ outcome: { rejected } }),
        onSuccess: (result) => {
          if ("replayed" in result) return { outcome: { accepted: result.replayed } };
          const { state: match, replies } = result.changed;
          return { outcome: { accepted: { version: match.version } }, next: { match, replies } };
        },
      }),
    ),
  );
}

/** What one session may see: never the draw pile, and never another player's session. */
export function snapshotFor(
  state: MatchState,
  sessionId: string,
  onlineSessions: ReadonlySet<string>,
): MatchSnapshot {
  return decodeView(
    callEngine({ snapshot: { state, session: sessionId, online: [...onlineSessions] } }),
  ).view.snapshot;
}
