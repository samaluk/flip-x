import { snapshotFor } from "@/game/application/match-room";
import type { PlayerRoundState, RoundRuntime } from "@/game/logic/round-state";
import type { RoundEvent } from "@/game/logic/latest-round-event";
import type { GameSettings } from "@/game/logic/game-settings";
import type { MatchSnapshot, RoundHistoryEntry } from "@/game/logic/match-snapshot";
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
  const players = args.players.map((p) => ({ ...p, sessionId: p.playerId }));
  return snapshotFor(
    {
      ...args,
      lobbyCode: args.lobbyCode ?? "ABCD",
      winnerPlayerId: args.winnerPlayerId ?? null,
      hostPlayerId: args.hostPlayerId ?? null,
      maxNumberCardValue: args.settings?.maxNumberCardValue ?? 12,
      players,
      hands: Object.values(args.playerStates),
      completedRounds: args.roundHistory
        .filter((r) => r.phase === "completed")
        .map((r) => ({
          roundNumber: r.roundNumber,
          scores: Object.fromEntries(r.scores.map((score) => [score.playerId, score.roundScore])),
        })),
    },
    args.viewerPlayerId ?? "",
    new Set(players.filter((p) => p.isOnline).map((p) => p.playerId)),
  );
}
