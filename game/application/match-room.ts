import * as Effect from "effect/Effect";
import * as Random from "effect/Random";
import * as Schema from "effect/Schema";
import { APP_ERROR_WIRE_CODE } from "../../shared/lib/errors/app-error-wire-code";
import { AppErrorSchema, type AppError } from "../../shared/lib/errors/domain";
import { callEngine } from "../engine/wasm-module";
import { MatchState } from "../logic/match-state";
import { MatchSnapshot, Rejection } from "../logic/match-snapshot";
import type { MatchRequest } from "../protocol/match-protocol";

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

const decodeChange = Schema.decodeUnknownSync(
  Schema.Union([
    Schema.Struct({ changed: Schema.Struct({ state: MatchState }) }),
    Schema.Struct({ rejected: Schema.Struct({ reason: Rejection }) }),
  ]),
);
const decodeView = Schema.decodeUnknownSync(
  Schema.Struct({ view: Schema.Struct({ snapshot: MatchSnapshot }) }),
);
const decodeError = Schema.decodeUnknownSync(AppErrorSchema);
const randomWord = Random.nextIntBetween(0, 0xffff_ffff);

function change(
  input: unknown,
  details: Record<string, unknown>,
): Effect.Effect<MatchState, AppError> {
  return Effect.gen(function* () {
    const result = decodeChange(callEngine(input));
    if ("changed" in result) return result.changed.state;
    const { reason } = result.rejected;
    return yield* Effect.fail(
      decodeError({ _tag: reason, message: APP_ERROR_WIRE_CODE[reason], ...details }),
    );
  });
}

export function createMatch(match: NewMatch): Effect.Effect<MatchState, AppError> {
  return change(
    { create: { input: { ...match, hostName: match.hostName.trim() } } },
    { colorId: match.hostColorId },
  );
}

export function performRequest(
  state: MatchState,
  session: string,
  input: MatchRequest,
): Effect.Effect<MatchState, AppError> {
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
      { perform: { state, session, request, keys, seed } },
      { ...details, matchId: state.matchId, minPlayers: 2 },
    );
  });
}

/** What one session may see: never the draw pile, and never another player's session. */
export function snapshotFor(
  state: MatchState,
  sessionId: string,
  onlinePlayerIds: ReadonlySet<string>,
): MatchSnapshot {
  return decodeView(
    callEngine({ snapshot: { state, session: sessionId, online: [...onlinePlayerIds] } }),
  ).view.snapshot;
}
