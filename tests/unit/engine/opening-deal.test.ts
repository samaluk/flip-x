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

  it("keeps dealing after a player freezes themselves with the first card", () => {
    const paused = dealRound(testPlayers3P, [
      actionCard("freeze-opening", "freeze"),
      numberCard("p2-opening", 2),
      numberCard("p3-opening", 3),
    ]);
    const resumed = resolveAction(testPlayers3P, paused.round, paused.playerStates, "p1");

    expect(resumed.playerStates.p1?.status).toBe("frozen");
    expect(resumed.playerStates.p2?.numberCards).toEqual([numberCard("p2-opening", 2)]);
    expect(resumed.playerStates.p3?.numberCards).toEqual([numberCard("p3-opening", 3)]);
    expect(resumed.round).toMatchObject({ phase: "player_turns", activePlayerId: "p2" });
  });

  it("finishes the deal after an opening Flip Three without dealing its target again", () => {
    let state = dealRound(testPlayers3P, [
      actionCard("flip3-opening", "flip_three"),
      numberCard("a", 4),
      numberCard("b", 5),
      numberCard("c", 6),
      numberCard("p3-opening", 3),
    ]);
    state = resolveAction(testPlayers3P, state.round, state.playerStates, "p2");
    expect(state.round).toMatchObject({
      activePlayerId: "p2",
      pendingFlip3: { cardsRemaining: 3 },
    });
    for (let draw = 0; draw < 3; draw += 1) {
      state = takeTurn(testPlayers3P, state.round, state.playerStates, "p2", "hit");
    }

    expect(state.playerStates.p2?.numberCards).toHaveLength(3);
    expect(state.playerStates.p3?.numberCards).toEqual([numberCard("p3-opening", 3)]);
    expect(state.round).toMatchObject({ phase: "player_turns", activePlayerId: "p1" });
  });

  it("starts turns with the dealer after the last opening card needs a choice", () => {
    const paused = dealRound(testPlayers3P, [
      numberCard("p1-opening", 1),
      numberCard("p2-opening", 2),
      actionCard("freeze-opening", "freeze"),
    ]);
    const resumed = resolveAction(testPlayers3P, paused.round, paused.playerStates, "p2");

    expect(resumed.round).toMatchObject({ phase: "player_turns", activePlayerId: "p1" });
  });

  it("assigns an opening Flip Three at once when nobody else is left", () => {
    let state = dealRound(testPlayers3P, [
      actionCard("freeze-1", "freeze"),
      actionCard("freeze-2", "freeze"),
      actionCard("flip3-opening", "flip_three"),
      numberCard("next", 2),
    ]);
    state = resolveAction(testPlayers3P, state.round, state.playerStates, "p1");
    state = resolveAction(testPlayers3P, state.round, state.playerStates, "p2");

    expect(state.round).toMatchObject({
      phase: "player_turns",
      activePlayerId: "p3",
      pendingFlip3: { sourcePlayerId: "p3", targetPlayerId: "p3", cardsRemaining: 3 },
    });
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

  it("resumes a stored round whose opening deal was cut short", () => {
    const playerStates = createPlayerRoundStates();
    playerStates.p1.status = "active";
    playerStates.p1.heldActionCards = [actionCard("stranded", "freeze")];
    const round = createRoundRuntime({
      phase: "player_turns",
      openingSeatIndex: 1,
      drawPile: [numberCard("hit", 8), numberCard("p2-late", 2), numberCard("p3-late", 3)],
    });

    const asked = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");
    expect(asked.round.pendingAction).toMatchObject({ actionKind: "freeze", resume: "dealing" });

    const dealt = resolveAction(testPlayers3P, asked.round, asked.playerStates, "p2");
    expect(dealt.playerStates.p2).toMatchObject({ status: "frozen", numberCards: [] });
    expect(dealt.playerStates.p3?.numberCards).toEqual([numberCard("p2-late", 2)]);
    expect(dealt.round).toMatchObject({ phase: "player_turns", activePlayerId: "p1" });
  });

  it("lets players in without a card when the deck cannot reach them", () => {
    const { round, playerStates } = dealRound(testPlayers3P, [numberCard("only", 5)]);

    expect(round).toMatchObject({ phase: "player_turns", activePlayerId: "p1" });
    expect(playerStates.p3).toMatchObject({ status: "active", numberCards: [] });
  });

  it("starts with the dealer after a stored choice on the last opening card", () => {
    const paused = dealRound(testPlayers3P, [
      numberCard("p1-opening", 1),
      numberCard("p2-opening", 2),
      actionCard("freeze-opening", "freeze"),
    ]);
    const stored = { ...paused.round, turnSeatIndex: 0, openingSeatIndex: 3 };

    const resumed = resolveAction(testPlayers3P, stored, paused.playerStates, "p2");

    expect(resumed.round.activePlayerId).toBe("p1");
  });
});
