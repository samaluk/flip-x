import { buildMatchSnapshot } from "@/tests/builders/table-view";

import { playerRoundState } from "./player-round-state";

export type MatchSnapshotArgs = Parameters<typeof buildMatchSnapshot>[0];

function matchSnapshotArgs(overrides: Partial<MatchSnapshotArgs> = {}): MatchSnapshotArgs {
  return {
    matchId: "match-1",
    status: "in_progress",
    version: 1,
    hostPlayerId: null,
    targetScore: 200,
    currentRoundNumber: 1,
    dealerSeat: 0,
    viewerPlayerId: null,
    round: null,
    players: [
      {
        playerId: "p1",
        displayName: "Alex",
        seatIndex: 0,
        totalScore: 0,
        isOnline: true,
      },
    ],
    playerStates: {
      p1: playerRoundState({ playerId: "p1" }),
    },
    latestEvent: null,
    roundHistory: [],
    ...overrides,
  };
}

export function buildTestMatchSnapshot(overrides: Partial<MatchSnapshotArgs> = {}) {
  return buildMatchSnapshot(matchSnapshotArgs(overrides));
}
