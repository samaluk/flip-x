import type { RoundHistoryEntry } from "./match-snapshot";

export type MatchStatus = "setup" | "in_progress" | "completed";

export type PlayerScoreSummary = {
  playerId: string;
  totalScore: number;
  seatIndex: number;
};

export type CompletedRoundSummary = {
  roundNumber: number;
  scoreByPlayerId: Map<string, number>;
};

export type ProjectedRoundSummary = {
  roundNumber: number;
  pointsAtRiskByPlayerId: Map<string, number>;
};

function buildPlayerRoundScoreEntry(
  playerId: string,
  roundScore: number,
  totalScore: number,
  targetScore: number,
) {
  return {
    playerId,
    roundScore,
    totalScore,
    pointsToTarget: Math.max(targetScore - totalScore, 0),
    reachedTarget: totalScore >= targetScore,
  };
}

export function calculateRoundHistory(args: {
  targetScore: number;
  currentRoundNumber: number;
  matchStatus: MatchStatus;
  players: PlayerScoreSummary[];
  completedRounds: CompletedRoundSummary[];
  projectedRound: ProjectedRoundSummary | null;
}): RoundHistoryEntry[] {
  const orderedPlayers = [...args.players].toSorted(
    (left, right) => left.seatIndex - right.seatIndex,
  );
  const runningTotals = new Map(orderedPlayers.map((player) => [player.playerId, 0]));

  const history: RoundHistoryEntry[] = [...args.completedRounds]
    .toSorted((left, right) => left.roundNumber - right.roundNumber)
    .map((round) => ({
      roundNumber: round.roundNumber,
      phase: "completed",
      isCurrentRound: false,
      scores: orderedPlayers.map((player) => {
        const roundScore = round.scoreByPlayerId.get(player.playerId) ?? 0;
        const totalScore = (runningTotals.get(player.playerId) ?? 0) + roundScore;
        runningTotals.set(player.playerId, totalScore);

        return buildPlayerRoundScoreEntry(
          player.playerId,
          roundScore,
          totalScore,
          args.targetScore,
        );
      }),
    }));

  if (args.matchStatus === "completed" || args.projectedRound === null) {
    return history;
  }

  history.push({
    roundNumber: args.currentRoundNumber,
    phase: "projected",
    isCurrentRound: true,
    scores: orderedPlayers.map((player) => {
      const roundScore = args.projectedRound?.pointsAtRiskByPlayerId.get(player.playerId) ?? 0;
      const totalScore = player.totalScore + roundScore;

      return buildPlayerRoundScoreEntry(player.playerId, roundScore, totalScore, args.targetScore);
    }),
  });

  return history;
}
