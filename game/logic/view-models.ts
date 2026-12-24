import { scoreHands } from "../engine/engine";
import {
  createDefaultPlayerRoundState,
  type PlayerRoundState,
  type RoundRuntime,
} from "./round-state";
import type { RoundEvent } from "./events";
import { buildGameSettingsSnapshot, settingsFromMatch, type GameSettings } from "./game-settings";
import { toLatestRoundEvent } from "./latest-round-event";
import type { MatchSnapshot, RoundHistoryEntry } from "./match-snapshot";

export type { MatchSnapshot, RoundHistoryEntry } from "./match-snapshot";

export function buildMatchSnapshot(args: {
  matchId: string;
  status: MatchSnapshot["status"];
  version: number;
  lobbyCode?: string;
  hostPlayerId?: string | null;
  winnerPlayerId?: string;
  targetScore: number;
  settings?: GameSettings;
  currentRoundNumber: number;
  dealerSeat: number;
  viewerPlayerId: string | null;
  round: RoundRuntime | null;
  players: Array<{
    playerId: string;
    displayName: string;
    colorId?: string;
    seatIndex: number;
    totalScore: number;
    isOnline: boolean;
  }>;
  playerStates: Record<string, PlayerRoundState>;
  latestEvent: RoundEvent | null;
  roundHistory: RoundHistoryEntry[];
}): MatchSnapshot {
  const settings = buildGameSettingsSnapshot(
    args.settings ?? settingsFromMatch({ targetScore: args.targetScore }),
  );
  const hands = args.players
    .toSorted((left, right) => left.seatIndex - right.seatIndex)
    .map((player) => ({
      player,
      playerState:
        args.playerStates[player.playerId] ?? createDefaultPlayerRoundState(player.playerId),
    }));
  const scoreBreakdowns = scoreHands(hands.map(({ playerState }) => playerState));
  const players = hands.map(({ player, playerState }) => {
    return {
      playerId: player.playerId,
      displayName: player.displayName,
      colorId: player.colorId,
      seatIndex: player.seatIndex,
      totalScore: player.totalScore,
      isOnline: player.isOnline,
      roundStatus: playerState.status,
      pointsAtRisk: playerState.pointsAtRisk,
      numberCards: playerState.numberCards,
      modifierCards: playerState.modifierCards,
      heldActionCards: playerState.heldActionCards.map((card) => ({
        label: card.label,
        actionKind: card.actionKind,
      })),
      receivedActionCards: playerState.receivedActionCards.map((card) => ({
        label: card.label,
        actionKind: card.actionKind,
      })),
      scoreBreakdown: scoreBreakdowns[playerState.playerId],
      bustCard: playerState.bustCard ?? null,
    };
  });

  const latestEvent = args.latestEvent
    ? (() => {
        const playerMap = new Map(args.players.map((p) => [p.playerId, p.displayName]));
        const actorName = args.latestEvent.actorPlayerId
          ? playerMap.get(args.latestEvent.actorPlayerId)
          : null;
        const targetName =
          args.latestEvent.targetPlayerId &&
          args.latestEvent.targetPlayerId !== args.latestEvent.actorPlayerId
            ? playerMap.get(args.latestEvent.targetPlayerId)
            : null;
        let playerNames: string | undefined;
        if (actorName && targetName && actorName !== targetName) {
          playerNames = `${actorName} → ${targetName}`;
        } else if (actorName) {
          playerNames = actorName;
        }
        return toLatestRoundEvent(args.latestEvent, playerNames);
      })()
    : null;

  return {
    matchId: args.matchId,
    status: args.status,
    version: args.version,
    targetScore: args.targetScore,
    settings,
    currentRoundNumber: args.currentRoundNumber,
    dealerSeat: args.dealerSeat,
    viewerPlayerId: args.viewerPlayerId,
    activePlayerId:
      args.round && args.round.phase !== "completed" ? args.round.activePlayerId : null,
    pendingAction: args.round?.pendingAction ?? null,
    pendingFlip3: args.round?.pendingFlip3
      ? {
          sourcePlayerId: args.round.pendingFlip3.sourcePlayerId,
          targetPlayerId: args.round.pendingFlip3.targetPlayerId,
          cardsRemaining: args.round.pendingFlip3.cardsRemaining,
          deferredActionCards: args.round.pendingFlip3.deferredActionCards.map((card) => ({
            label: card.label,
            actionKind: card.actionKind,
          })),
        }
      : null,
    roundStatus: args.round?.phase ?? null,
    endedBy: args.round?.endedBy ?? null,
    players,
    latestEvent,
    roundHistory: args.roundHistory,
    ...(args.winnerPlayerId ? { winnerPlayerId: args.winnerPlayerId } : {}),
    ...(args.lobbyCode ? { lobbyCode: args.lobbyCode } : {}),
    ...(args.hostPlayerId && args.viewerPlayerId
      ? { isHost: args.hostPlayerId === args.viewerPlayerId }
      : {}),
  };
}
