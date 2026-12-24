import { MatchTable } from "@/tests/builders/match-table";

import type { ReplayHarness } from "./scenario-runner";

/** Runs replay scenarios on one match, without a server. */
export function createDeterministicReplayHarness(): ReplayHarness {
  let table = MatchTable.open();
  const nameOf = (sessionId: string) =>
    table.state.players.find((player) => player.sessionId === sessionId)!.displayName;

  return {
    createStartedMatch: async (playerNames, { deterministicStart }) => {
      table = MatchTable.started(playerNames, deterministicStart?.roundSeed.drawPile);
      return {
        matchId: table.state.matchId,
        sessions: table.state.players.map(({ displayName, sessionId }) => ({
          name: displayName,
          sessionId,
        })),
        started: table.seenBy(playerNames[0]!),
      };
    },
    advanceUntilRoundBoundary: async () => {
      table.finishRound();
      return table.seenBy(table.state.players[0]!.displayName);
    },
    startDeterministicNextRound: async (_matchId, sessionId, expectedVersion, deterministicStart) =>
      table.send(nameOf(sessionId), {
        type: "START_NEXT_ROUND",
        expectedVersion,
        ...(deterministicStart ? { deterministicStart } : {}),
      }),
    takeTurn: async (_matchId, sessionId, action, expectedVersion) =>
      table.send(nameOf(sessionId), { type: "TAKE_TURN", action, expectedVersion }),
    resolveAction: async (_matchId, sessionId, targetPlayerId, expectedVersion) =>
      table.send(nameOf(sessionId), { type: "RESOLVE_ACTION", targetPlayerId, expectedVersion }),
  };
}
