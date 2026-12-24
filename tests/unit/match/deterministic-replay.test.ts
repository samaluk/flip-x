import { describe, expect, it } from "vite-plus/test";

import { MatchTable } from "@/tests/builders/match-table";
import {
  BASIC_DETERMINISTIC_SETUP_SCENARIO,
  cloneReplayScenario,
  createDeterministicReplayHarness,
  DIVERGED_REPLAY_SCENARIO,
  describeReplayResult,
  EXTRA_STEP_REPLAY_SCENARIO,
  INCOMPLETE_REPLAY_SCENARIO,
  MATCH_REPLAY_SCENARIO,
  ROUND_REPLAY_SCENARIO,
  runDeterministicReplayScenario,
} from "@/tests/fixtures/deterministic";
import { numberCard } from "@/tests/builders/cards";

const replay = (scenario: typeof MATCH_REPLAY_SCENARIO) =>
  runDeterministicReplayScenario(cloneReplayScenario(scenario), createDeterministicReplayHarness());

describe("deterministic replay", () => {
  it.each([MATCH_REPLAY_SCENARIO, ROUND_REPLAY_SCENARIO])(
    "replays $name step by step",
    async (scenario) => {
      const result = await replay(scenario);

      expect(result, describeReplayResult(result)).toMatchObject({
        status: "matched",
        stepsConsumed: scenario.decisionScript.length,
        finalOutcome: { roundStatus: "completed" },
      });
    },
  );

  it("stops at the first step that differs", async () => {
    expect(await replay(DIVERGED_REPLAY_SCENARIO)).toMatchObject({
      status: "diverged",
      divergence: { stepNumber: 2 },
    });
  });

  it.each([INCOMPLETE_REPLAY_SCENARIO, EXTRA_STEP_REPLAY_SCENARIO])(
    "calls the script of $name invalid",
    async (scenario) => {
      expect((await replay(scenario)).status).toBe("invalid");
    },
  );
});

describe("stacked decks", () => {
  it("deals the opening hands and the next round from the given piles", () => {
    const { playerNames, startMatch, startNextRound } = BASIC_DETERMINISTIC_SETUP_SCENARIO;
    const table = MatchTable.started(playerNames, startMatch.roundSeed.drawPile);
    const opening = table.seenBy("Host");
    expect(opening.players.map(({ numberCards }) => numberCards[0]?.numberValue)).toEqual([1, 7]);

    table.finishRound();
    const next = table.send("Host", {
      type: "START_NEXT_ROUND",
      expectedVersion: table.version,
      deterministicStart: startNextRound,
    });

    const [host, guest] = next.players;
    expect(next).toMatchObject({
      currentRoundNumber: 2,
      roundStatus: "resolving_action",
      pendingAction: { sourcePlayerId: host!.playerId, actionKind: "freeze", resume: "dealing" },
    });
    expect(host!.heldActionCards).toEqual([{ actionKind: "freeze", label: "freeze" }]);
    expect(guest!.modifierCards[0]?.modifierValue).toBe(4);
  });

  it("deals from the seat after the new dealer", () => {
    const table = MatchTable.started(["Host", "Guest", "Third"]);
    table.finishRound();

    const next = table.send("Host", {
      type: "START_NEXT_ROUND",
      expectedVersion: table.version,
      deterministicStart: {
        roundSeed: {
          drawPile: [
            numberCard("seat-1", 1),
            numberCard("seat-2", 2),
            numberCard("seat-0", 3),
            numberCard("rest", 11),
          ],
        },
      },
    });

    expect(next).toMatchObject({
      currentRoundNumber: 2,
      dealerSeat: 1,
      roundStatus: "player_turns",
    });
    expect(next.players.map(({ numberCards }) => numberCards[0]?.numberValue)).toEqual([3, 1, 2]);
    expect(table.nameOf(next.activePlayerId)).toBe("Guest");
  });
});
