import * as Effect from "effect/Effect";
import type { SessionId } from "convex-helpers/server/sessions";

import type { Doc, Id } from "../../convex/_generated/dataModel";
import type { MutationCtx } from "../../convex/_generated/server";
import {
  type AppError,
  deckExhausted,
  insufficientPlayers,
  invalidAction,
  invalidMatchState,
  invalidTarget,
  invalidTurn,
  matchNotFound,
  notHost,
  playerNotJoined,
  staleGameState,
} from "../../shared/lib/errors/domain";
import { assertNever } from "../../shared/lib/utils";
import { captureAnalyticsEvents } from "../../shared/analytics/service";
import {
  type CommandRejected,
  type EngineCommand,
  type EnginePosition,
  executeCommand,
} from "../engine/engine";
import type { MatchAggregate } from "../infrastructure/load-match-aggregate";
import { settingsFromMatch } from "../logic/game-settings";
import type { GameCommand } from "./game-command";
import type { MatchSnapshot } from "../logic/view-models";
import type { GameTransition } from "./game-transition";
import {
  AppClock,
  CommandResultStore,
  IdempotencyStore,
  makeProductionCommandLayer,
  MatchAggregateStore,
  MatchSnapshotStore,
  type RunGameCommandServices,
} from "./services";
import { buildGameCommandAnalyticsEvents } from "./analytics";

export type RunGameCommandInput = {
  matchId: Id<"matches">;
  sessionId: SessionId;
  command: GameCommand;
};

const MIN_PLAYERS = 2;

function toAppError(reason: CommandRejected["reason"], matchId: Id<"matches">): AppError {
  switch (reason) {
    case "MatchNotFound":
      return matchNotFound({ matchId: String(matchId) });
    case "PlayerNotJoined":
      return playerNotJoined();
    case "NotHost":
      return notHost();
    case "InsufficientPlayers":
      return insufficientPlayers({ minPlayers: MIN_PLAYERS });
    case "InvalidMatchState":
      return invalidMatchState();
    case "InvalidTurn":
      return invalidTurn();
    case "InvalidAction":
      return invalidAction();
    case "InvalidTarget":
      return invalidTarget();
    case "DeckExhausted":
      return deckExhausted();
    default:
      return assertNever(reason);
  }
}

function toEngineCommand(command: GameCommand): EngineCommand {
  switch (command.type) {
    case "START_MATCH":
    case "START_NEXT_ROUND":
      return { type: command.type, drawPile: command.deterministicStart?.roundSeed.drawPile };
    case "TAKE_TURN":
      return { type: command.type, action: command.action };
    case "RESOLVE_ACTION":
      return { type: command.type, targetPlayerId: command.targetPlayerId };
    default:
      return assertNever(command);
  }
}

function toEnginePosition(match: Doc<"matches">, aggregate: MatchAggregate): EnginePosition {
  return {
    match: {
      status: match.status,
      hostPlayerId: match.hostPlayerId ?? null,
      winnerPlayerId: match.winnerPlayerId ?? null,
      dealerSeat: match.dealerSeat,
      currentRoundNumber: match.currentRoundNumber,
      ...settingsFromMatch(match),
    },
    players: aggregate.players.map((player) => ({
      playerId: String(player._id),
      seatIndex: player.seatIndex,
      totalScore: player.totalScore,
    })),
    viewerPlayerId: aggregate.viewerPlayerId,
    playerStates: aggregate.playerStates,
    round: aggregate.roundRuntime,
  };
}

function roundWriteFor(
  command: GameCommand,
  latestRound: Doc<"rounds"> | null,
  nowMillis: number,
): GameTransition["roundWrite"] {
  const startsRound = command.type === "START_MATCH" || command.type === "START_NEXT_ROUND";
  return latestRound && !startsRound
    ? { kind: "update", roundId: latestRound._id }
    : { kind: "create", startedAt: nowMillis };
}

function transitionMatch(
  input: RunGameCommandInput,
  match: Doc<"matches">,
  aggregate: MatchAggregate,
  nowMillis: number,
): Effect.Effect<GameTransition, AppError> {
  return executeCommand(toEnginePosition(match, aggregate), toEngineCommand(input.command)).pipe(
    Effect.mapError((rejection) => toAppError(rejection.reason, input.matchId)),
    Effect.map((outcome) => ({
      ...outcome,
      command: input.command.type,
      roundWrite: roundWriteFor(input.command, aggregate.latestRound, nowMillis),
    })),
  );
}

export function runGameCommand(
  ctx: MutationCtx,
  input: RunGameCommandInput,
): Effect.Effect<MatchSnapshot, AppError> {
  return runGameCommandProgram(input).pipe(Effect.provide(makeProductionCommandLayer(ctx)));
}

export function runGameCommandProgram(
  input: RunGameCommandInput,
): Effect.Effect<MatchSnapshot, AppError, RunGameCommandServices> {
  return Effect.gen(function* () {
    const aggregateStore = yield* MatchAggregateStore;
    const commandResultStore = yield* CommandResultStore;
    const snapshotStore = yield* MatchSnapshotStore;
    const idempotencyStore = yield* IdempotencyStore;
    const clock = yield* AppClock;
    const nowMillis = yield* clock.nowMillis;

    const idempotentResult = yield* idempotencyStore.get(
      input.matchId,
      input.command.idempotencyKey,
      nowMillis,
    );
    if (idempotentResult) {
      return idempotentResult;
    }

    const aggregate = yield* aggregateStore.load(input.matchId, input.sessionId);
    const { match, playerIdMap } = aggregate;

    if (!match) {
      return yield* matchNotFound({ matchId: String(input.matchId) });
    }

    if (match.version !== input.command.expectedVersion) {
      return yield* staleGameState({
        expectedVersion: input.command.expectedVersion,
        actualVersion: match.version,
      });
    }

    const transition = yield* transitionMatch(input, match, aggregate, nowMillis);

    yield* commandResultStore.save({
      match,
      playerIdMap,
      transition,
      nowMillis,
    });

    const snapshot = yield* snapshotStore.buildLatest(input.matchId, input.sessionId);
    if (!snapshot) {
      return yield* matchNotFound({ matchId: String(input.matchId) });
    }

    yield* captureAnalyticsEvents(
      buildGameCommandAnalyticsEvents({
        command: input.command,
        sessionId: input.sessionId,
        aggregate,
        transition,
        snapshot,
      }),
    );

    yield* idempotencyStore.put(
      {
        matchId: input.matchId,
        command: input.command,
        snapshot,
      },
      nowMillis,
    );

    return snapshot;
  });
}
