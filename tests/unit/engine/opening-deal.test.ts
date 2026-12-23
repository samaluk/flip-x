import { describe, expect, it } from "vite-plus/test";

import type { ActionCard } from "@/game/logic/card-types";
import { actionCard, numberCard } from "@/tests/builders/cards";
import { dealRound, resolveAction, takeTurn } from "@/tests/builders/engine";
import {
  createPlayerRoundStates,
  createRoundRuntime,
  testPlayers2P,
  testPlayers3P,
  testPlayers4P,
} from "@/tests/builders/round-runtime";

const THREE_PLAYER_OPENING_DRAW_PILE = [
  numberCard("c1", 1),
  numberCard("c2", 2),
  numberCard("c3", 3),
];

function assertThreePlayerOpeningPendingOnFirstCard(
  firstOpeningCard: ActionCard,
  expectedActionKind: ActionCard["actionKind"],
) {
  const resolved = dealRound(testPlayers3P, [
    firstOpeningCard,
    numberCard("c2", 2),
    numberCard("c3", 3),
  ]);
  expect(resolved.round.phase).toBe("resolving_action");
  expect(resolved.round.pendingAction).toMatchObject({
    sourcePlayerId: "p1",
    actionKind: expectedActionKind,
    resume: "dealing",
  });
  return resolved;
}

describe("opening deal", () => {
  it("deals the opening round and advances to player turns", () => {
    const resolved = dealRound(testPlayers3P, THREE_PLAYER_OPENING_DRAW_PILE);

    expect(resolved.round.phase).toBe("player_turns");
    expect(resolved.playerStates.p1.numberCards[0]?.numberValue).toBe(1);
    expect(resolved.playerStates.p2.numberCards[0]?.numberValue).toBe(2);
    expect(resolved.playerStates.p3.numberCards[0]?.numberValue).toBe(3);
  });

  it("deals every player when the round starts with dealer seat 1 in a three-player game", () => {
    const resolved = dealRound(testPlayers3P, THREE_PLAYER_OPENING_DRAW_PILE, 1);

    expect(resolved.round.phase).toBe("player_turns");
    expect(resolved.playerStates.p2.numberCards[0]?.numberValue).toBe(1);
    expect(resolved.playerStates.p3.numberCards[0]?.numberValue).toBe(2);
    expect(resolved.playerStates.p1.numberCards[0]?.numberValue).toBe(3);
  });

  it("deals both players when the round starts with dealer seat 1 in a two-player game", () => {
    const resolved = dealRound(testPlayers2P, [numberCard("c1", 4), numberCard("c2", 9)], 1);

    expect(resolved.round.phase).toBe("player_turns");
    expect(resolved.playerStates.p2.numberCards[0]?.numberValue).toBe(4);
    expect(resolved.playerStates.p1.numberCards[0]?.numberValue).toBe(9);
  });

  it("resumes opening deal from the next undealt seat after a pending action resolves", () => {
    const paused = dealRound(testPlayers4P, [
      numberCard("c1", 1),
      numberCard("c2", 2),
      actionCard("freeze-opening", "freeze"),
      numberCard("c4", 4),
    ]);

    expect(paused.round.phase).toBe("resolving_action");
    expect(paused.round.pendingAction).toMatchObject({
      sourcePlayerId: "p3",
      actionKind: "freeze",
      resume: "dealing",
    });

    const resumed = resolveAction(testPlayers4P, paused.round, paused.playerStates, "p1");

    expect(resumed.round.phase).toBe("player_turns");
    expect(resumed.playerStates.p4.numberCards[0]?.numberValue).toBe(4);
    expect(resumed.playerStates.p1.receivedActionCards).toEqual([
      actionCard("freeze-opening", "freeze"),
    ]);
  });

  it("skips a player frozen before their opening card", () => {
    const paused = dealRound(testPlayers3P, [
      actionCard("freeze-opening", "freeze"),
      numberCard("p3-opening", 3),
      numberCard("left-in-deck", 9),
    ]);
    const resumed = resolveAction(testPlayers3P, paused.round, paused.playerStates, "p2");

    expect(resumed.round.phase).toBe("player_turns");
    expect(resumed.playerStates.p2.status).toBe("frozen");
    expect(resumed.playerStates.p2.numberCards).toEqual([]);
    expect(resumed.playerStates.p3.numberCards).toEqual([numberCard("p3-opening", 3)]);
    expect(resumed.round.drawPile).toEqual([numberCard("left-in-deck", 9)]);
  });

  it("creates pending action when first player gets freeze as their first card", () => {
    const resolved = assertThreePlayerOpeningPendingOnFirstCard(
      actionCard("freeze-first", "freeze"),
      "freeze",
    );
    expect(resolved.playerStates.p1.status).toBe("active");
    expect(resolved.playerStates.p1.receivedActionCards).toHaveLength(0);
  });

  it("keeps an auto-targeted Flip Three pending during the opening deal", () => {
    const playerStates = createPlayerRoundStates();
    playerStates.p1.status = "active";
    playerStates.p1.heldActionCards = [actionCard("freeze-opening", "freeze")];
    playerStates.p3.status = "frozen";
    const round = createRoundRuntime();
    round.phase = "resolving_action";
    round.pendingAction = {
      sourcePlayerId: "p1",
      actionKind: "freeze",
      eligibleTargetIds: ["p1", "p2"],
      resume: "dealing",
    };
    round.drawPile = [actionCard("flip3-opening", "flip_three"), numberCard("next", 2)];

    const resolved = resolveAction(testPlayers3P, round, playerStates, "p2");

    expect(resolved.round.phase).toBe("player_turns");
    expect(resolved.round.activePlayerId).toBe("p1");
    expect(resolved.round.pendingFlip3).toMatchObject({
      sourcePlayerId: "p1",
      targetPlayerId: "p1",
      cardsRemaining: 3,
    });
    expect(resolved.round.drawPile).toEqual([numberCard("next", 2)]);

    const nextDraw = takeTurn(testPlayers3P, resolved.round, resolved.playerStates, "p1", "hit");
    expect(nextDraw.round.pendingFlip3?.cardsRemaining).toBe(2);
    expect(nextDraw.playerStates.p1.numberCards).toEqual([numberCard("next", 2)]);
    expect(nextDraw.round.activePlayerId).toBe("p1");
  });

  it("creates pending action when first player gets Flip Three as their first card", () => {
    const resolved = assertThreePlayerOpeningPendingOnFirstCard(
      actionCard("flip3-first", "flip_three"),
      "flip_three",
    );
    expect(resolved.round.pendingAction?.eligibleTargetIds).toEqual(["p1", "p2", "p3"]);
    expect(resolved.round.pendingFlip3).toBeNull();
    expect(resolved.playerStates.p1.heldActionCards).toEqual([
      actionCard("flip3-first", "flip_three"),
    ]);
  });
});
