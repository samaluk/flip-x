import * as Effect from "effect/Effect";
import * as Random from "effect/Random";
import * as Schema from "effect/Schema";
import { APP_ERROR_WIRE_CODE } from "../../shared/lib/errors/app-error-wire-code";
import { AppErrorSchema, type AppError } from "../../shared/lib/errors/domain";
import { callEngine } from "../engine/wasm-module";
import { decodeRoundEvent } from "../logic/events";
import { MatchState } from "../logic/match-state";
import { Permissions, Rejection } from "../logic/match-snapshot";
import { calculateRoundHistory } from "../logic/round-history";
import { buildMatchSnapshot, type MatchSnapshot } from "../logic/view-models";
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

const handsByPlayer = (hands: MatchState["hands"]) =>
  Object.fromEntries(hands.map((hand) => [hand.playerId, hand]));

const decodeChange = Schema.decodeUnknownSync(
  Schema.Union([
    Schema.Struct({ changed: Schema.Struct({ state: MatchState }) }),
    Schema.Struct({ rejected: Schema.Struct({ reason: Rejection }) }),
  ]),
);
const decodePermissions = Schema.decodeUnknownSync(
  Schema.Struct({ allowed: Schema.Struct({ permissions: Permissions }) }),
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

function roundHistoryOf(state: MatchState) {
  const { round } = state;
  return calculateRoundHistory({
    targetScore: state.targetScore,
    currentRoundNumber: state.currentRoundNumber,
    matchStatus: state.status,
    players: [...state.players],
    completedRounds: state.completedRounds.map(({ roundNumber, scores }) => ({
      roundNumber,
      scoreByPlayerId: new Map(Object.entries(scores)),
    })),
    projectedRound:
      round && round.phase !== "completed"
        ? {
            roundNumber: round.roundNumber,
            pointsAtRiskByPlayerId: new Map(
              state.hands.map((hand) => [hand.playerId, hand.pointsAtRisk]),
            ),
          }
        : null,
  });
}

/** What one session may see: never the draw pile, and never another player's session. */
export function snapshotFor(
  state: MatchState,
  sessionId: string,
  onlinePlayerIds: ReadonlySet<string>,
): MatchSnapshot {
  const viewer = playerForSession(state, sessionId);
  const { allowed } = decodePermissions(callEngine({ permissions: { state, session: sessionId } }));
  return {
    ...allowed,
    ...buildMatchSnapshot({
      matchId: state.matchId,
      status: state.status,
      version: state.version,
      lobbyCode: state.lobbyCode,
      hostPlayerId: state.hostPlayerId,
      winnerPlayerId: state.winnerPlayerId ?? undefined,
      targetScore: state.targetScore,
      settings: { targetScore: state.targetScore, maxNumberCardValue: state.maxNumberCardValue },
      currentRoundNumber: state.currentRoundNumber,
      dealerSeat: state.dealerSeat,
      viewerPlayerId: viewer?.playerId ?? null,
      round: state.round,
      players: state.players.map(({ playerId, displayName, colorId, seatIndex, totalScore }) => ({
        playerId,
        displayName,
        colorId,
        seatIndex,
        totalScore,
        isOnline: onlinePlayerIds.has(playerId),
      })),
      playerStates: handsByPlayer(state.hands),
      latestEvent: state.latestEvent ? decodeRoundEvent(state.latestEvent) : null,
      roundHistory: roundHistoryOf(state),
    }),
  };
}
