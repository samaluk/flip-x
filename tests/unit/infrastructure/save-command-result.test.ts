import { describe, expect, it } from "vite-plus/test";

import type { Doc, Id } from "@/convex/_generated/dataModel";
import type { GameTransition } from "@/game/application/game-transition";
import { resolveMatchPatch } from "@/game/infrastructure/save-command-result";

const matchId = "match-1" as Id<"matches">;
const playerIds = new Map<string, Id<"players">>([
  ["p1", "p1-doc" as Id<"players">],
  ["p2", "p2-doc" as Id<"players">],
]);

function baseMatch(): Doc<"matches"> {
  return {
    _id: matchId,
    _creationTime: 1000,
    version: 3,
    status: "in_progress",
    targetScore: 200,
    currentRoundNumber: 1,
    dealerSeat: 0,
    lobbyCode: "TEST",
    updatedAt: 1000,
  } as Doc<"matches">;
}

const nextMatch: GameTransition["match"] = {
  status: "in_progress",
  hostPlayerId: "p1",
  winnerPlayerId: null,
  dealerSeat: 1,
  currentRoundNumber: 2,
  targetScore: 200,
  maxNumberCardValue: 12,
};

describe("resolveMatchPatch", () => {
  it("increments the version and stores the engine's match state", () => {
    expect(resolveMatchPatch(baseMatch(), nextMatch, playerIds, 2500)).toEqual({
      version: 4,
      updatedAt: 2500,
      status: "in_progress",
      currentRoundNumber: 2,
      dealerSeat: 1,
    });
  });

  it("resolves the winner's document id", () => {
    const won = { ...nextMatch, status: "completed", winnerPlayerId: "p2" } as const;

    expect(resolveMatchPatch(baseMatch(), won, playerIds, 3000)).toMatchObject({
      status: "completed",
      winnerPlayerId: "p2-doc",
    });
  });
});
