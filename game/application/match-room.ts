import * as Effect from "effect/Effect";

import {
  type AppError,
  deckExhausted,
  insufficientPlayers,
  invalidAction,
  invalidGameSettings,
  invalidHostName,
  invalidMatchState,
  invalidPlayerColor,
  invalidPlayerName,
  invalidTarget,
  invalidTurn,
  matchNotFound,
  nameAlreadyTaken,
  notHost,
  playerColorAlreadyTaken,
  playerNotJoined,
  staleGameState,
} from "../../shared/lib/errors/domain";
import { firstAvailablePlayerColorId, isPlayerColorId } from "../../shared/lib/player-colors";
import { assertNever } from "../../shared/lib/utils";
import {
  type CommandRejected,
  type EngineCommand,
  type EngineOutcome,
  type EnginePosition,
  executeCommand,
} from "../engine/engine";
import { decodeRoundEvent, encodeRoundEvent } from "../logic/events";
import {
  DEFAULT_GAME_SETTINGS,
  gameSettingsEqual,
  normalizeAndValidateGameSettings,
} from "../logic/game-settings";
import type { MatchState, SeatedPlayer } from "../logic/match-state";
import { calculateRoundHistory } from "../logic/round-history";
import { buildMatchSnapshot, type MatchSnapshot } from "../logic/view-models";
import type { MatchRequest } from "../protocol/match-protocol";

const MIN_PLAYERS = 2;
const MAX_NAME_LENGTH = 20;

type JoinRequest = Extract<MatchRequest, { type: "JOIN" }>;
type SettingsRequest = Extract<MatchRequest, { type: "UPDATE_SETTINGS" }>;
type GameRequest = Exclude<MatchRequest, JoinRequest | SettingsRequest>;

export type NewMatch = {
  matchId: string;
  lobbyCode: string;
  sessionId: string;
  hostName: string;
  hostColorId?: string;
};

function toAppError(reason: CommandRejected["reason"], matchId: string): AppError {
  switch (reason) {
    case "MatchNotFound":
      return matchNotFound({ matchId });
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

function toEngineCommand(request: GameRequest): EngineCommand {
  switch (request.type) {
    case "START_MATCH":
    case "START_NEXT_ROUND":
      return { type: request.type, drawPile: request.deterministicStart?.roundSeed.drawPile };
    case "TAKE_TURN":
      return { type: request.type, action: request.action };
    case "RESOLVE_ACTION":
      return { type: request.type, targetPlayerId: request.targetPlayerId };
    default:
      return assertNever(request);
  }
}

export function playerForSession(state: MatchState, sessionId: string) {
  return state.players.find((player) => player.sessionId === sessionId) ?? null;
}

const handsByPlayer = (hands: MatchState["hands"]) =>
  Object.fromEntries(hands.map((hand) => [hand.playerId, hand]));

function toEnginePosition(state: MatchState, sessionId: string): EnginePosition {
  return {
    match: {
      status: state.status,
      hostPlayerId: state.hostPlayerId,
      winnerPlayerId: state.winnerPlayerId,
      dealerSeat: state.dealerSeat,
      currentRoundNumber: state.currentRoundNumber,
      targetScore: state.targetScore,
      maxNumberCardValue: state.maxNumberCardValue,
    },
    players: state.players.map(({ playerId, seatIndex, totalScore }) => ({
      playerId,
      seatIndex,
      totalScore,
    })),
    viewerPlayerId: playerForSession(state, sessionId)?.playerId ?? null,
    playerStates: handsByPlayer(state.hands),
    round: state.round,
  };
}

function completedRoundsAfter(state: MatchState, { round, scoreBreakdowns }: EngineOutcome) {
  if (!scoreBreakdowns) {
    return state.completedRounds;
  }
  const scores = Object.fromEntries(
    Object.entries(scoreBreakdowns).map(([playerId, score]) => [playerId, score.finalRoundScore]),
  );
  return [
    ...state.completedRounds.filter(({ roundNumber }) => roundNumber !== round.roundNumber),
    { roundNumber: round.roundNumber, scores },
  ];
}

function afterCommand(state: MatchState, outcome: EngineOutcome): MatchState {
  const totals = new Map(outcome.players.map((player) => [player.playerId, player.totalScore]));
  const startsRound = state.round?.roundNumber !== outcome.round.roundNumber;
  const latestEvent = outcome.events.at(-1);
  const carriedEvent = startsRound ? null : state.latestEvent;
  return {
    ...state,
    status: outcome.match.status,
    version: state.version + 1,
    currentRoundNumber: outcome.match.currentRoundNumber,
    dealerSeat: outcome.match.dealerSeat,
    winnerPlayerId: outcome.match.winnerPlayerId ?? state.winnerPlayerId,
    players: state.players.map((player) => ({
      ...player,
      totalScore: totals.get(player.playerId) ?? player.totalScore,
    })),
    round: outcome.round,
    hands: Object.values(outcome.playerStates),
    latestEvent: latestEvent ? encodeRoundEvent(latestEvent) : carriedEvent,
    completedRounds: completedRoundsAfter(state, outcome),
  };
}

function requireVersion(state: MatchState, expectedVersion: number) {
  return state.version === expectedVersion
    ? Effect.void
    : Effect.fail(staleGameState({ expectedVersion, actualVersion: state.version }));
}

function playGame(state: MatchState, sessionId: string, request: GameRequest) {
  return Effect.gen(function* () {
    yield* requireVersion(state, request.expectedVersion);
    const outcome = yield* executeCommand(
      toEnginePosition(state, sessionId),
      toEngineCommand(request),
    ).pipe(Effect.mapError(({ reason }) => toAppError(reason, state.matchId)));
    return afterCommand(state, outcome);
  });
}

function updateSettings(state: MatchState, sessionId: string, request: SettingsRequest) {
  return Effect.gen(function* () {
    if (state.status !== "setup") {
      return yield* Effect.fail(invalidMatchState());
    }
    const viewer = playerForSession(state, sessionId);
    if (!viewer || viewer.playerId !== state.hostPlayerId) {
      return yield* Effect.fail(notHost());
    }
    yield* requireVersion(state, request.expectedVersion);
    const { targetScore, maxNumberCardValue } = state;
    const settings = yield* Effect.try({
      try: () =>
        normalizeAndValidateGameSettings({ targetScore, maxNumberCardValue, ...request.patch }),
      catch: () => invalidGameSettings(),
    });
    return gameSettingsEqual({ targetScore, maxNumberCardValue }, settings)
      ? state
      : { ...state, ...settings, version: state.version + 1 };
  });
}

function chooseColor(requested: string | undefined, others: readonly SeatedPlayer[]) {
  const taken = others.flatMap(({ colorId }) => (colorId === undefined ? [] : [colorId]));
  if (!requested) {
    return Effect.succeed(firstAvailablePlayerColorId(taken));
  }
  if (!isPlayerColorId(requested)) {
    return Effect.fail(invalidPlayerColor({ colorId: requested }));
  }
  return taken.includes(requested)
    ? Effect.fail(playerColorAlreadyTaken({ colorId: requested }))
    : Effect.succeed(requested);
}

const isValidName = (name: string) => name.length > 0 && name.length <= MAX_NAME_LENGTH;

const playerIdAt = (matchId: string, seatIndex: number) => `${matchId}:${seatIndex}`;

function seatPlayer(state: MatchState, sessionId: string, request: JoinRequest) {
  return Effect.gen(function* () {
    if (state.status === "completed") {
      return yield* Effect.fail(matchNotFound({ matchId: state.matchId }));
    }
    const displayName = request.playerName.trim();
    if (!isValidName(displayName)) {
      return yield* Effect.fail(invalidPlayerName());
    }
    const viewer = playerForSession(state, sessionId);
    const others = state.players.filter((player) => player !== viewer);
    const colorId = yield* chooseColor(request.playerColorId, others);
    if (others.some((other) => other.displayName.toLowerCase() === displayName.toLowerCase())) {
      return yield* Effect.fail(nameAlreadyTaken({ name: displayName }));
    }
    if (viewer) {
      const renamed = { ...viewer, displayName, colorId };
      return {
        ...state,
        players: state.players.map((player) => (player === viewer ? renamed : player)),
      };
    }
    const seatIndex = Math.max(-1, ...others.map((player) => player.seatIndex)) + 1;
    const playerId = playerIdAt(state.matchId, seatIndex);
    const joined = { playerId, sessionId, displayName, colorId, seatIndex, totalScore: 0 };
    return { ...state, players: [...state.players, joined] };
  });
}

export function createMatch(match: NewMatch): Effect.Effect<MatchState, AppError> {
  return Effect.gen(function* () {
    const { matchId, lobbyCode, sessionId } = match;
    const displayName = match.hostName.trim();
    if (!isValidName(displayName)) {
      return yield* Effect.fail(invalidHostName());
    }
    const colorId = yield* chooseColor(match.hostColorId, []);
    const playerId = playerIdAt(matchId, 0);
    return {
      matchId,
      lobbyCode,
      ...DEFAULT_GAME_SETTINGS,
      status: "setup",
      version: 0,
      currentRoundNumber: 0,
      dealerSeat: 0,
      hostPlayerId: playerId,
      winnerPlayerId: null,
      players: [{ playerId, sessionId, displayName, colorId, seatIndex: 0, totalScore: 0 }],
      round: null,
      hands: [],
      latestEvent: null,
      completedRounds: [],
    };
  });
}

/** The next state of the match, or why this session may not make the request now. */
export function performRequest(
  state: MatchState,
  sessionId: string,
  request: MatchRequest,
): Effect.Effect<MatchState, AppError> {
  switch (request.type) {
    case "JOIN":
      return seatPlayer(state, sessionId, request);
    case "UPDATE_SETTINGS":
      return updateSettings(state, sessionId, request);
    default:
      return playGame(state, sessionId, request);
  }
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
  return buildMatchSnapshot({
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
  });
}
