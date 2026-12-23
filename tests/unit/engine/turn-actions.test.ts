import { describe, expect, it } from "vite-plus/test";

import { actionCard, numberCard } from "@/tests/builders/cards";
import { activePlayerHitsDuplicateSeven } from "@/tests/builders/duplicate-seven-hit";
import { enginePosition, rejectionOf, resolveAction, takeTurn } from "@/tests/builders/engine";
import {
  createTurnRound,
  createActivePlayerStates,
  testPlayers3P,
} from "@/tests/builders/round-runtime";

describe("turn actions", () => {
  it("busts a player when they hit a duplicate number without Second Chance", () => {
    const { playerStates, round } = activePlayerHitsDuplicateSeven();

    const resolved = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");

    expect(resolved.playerStates.p1.status).toBe("busted");
    expect(resolved.playerStates.p1.pointsAtRisk).toBe(0);
    expect(resolved.playerStates.p1.numberCards).toEqual([numberCard("n1", 7)]);
    expect(resolved.playerStates.p1.bustCard?.numberValue).toBe(7);
    expect(resolved.playerStates.p1.bustCard?.id).toBe("dup");
  });

  it("does not set bustCard when Second Chance prevents a duplicate bust", () => {
    const playerStates = createActivePlayerStates();
    playerStates.p1.numberCards = [numberCard("n1", 7)];
    playerStates.p1.heldActionCards = [actionCard("sc-1", "second_chance")];
    const round = createTurnRound();
    round.drawPile = [numberCard("dup", 7)];

    const resolved = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");

    expect(resolved.playerStates.p1.status).toBe("active");
    expect(resolved.playerStates.p1.bustCard).toBeNull();
    expect(resolved.playerStates.p1.numberCards).toEqual([numberCard("n1", 7)]);
  });

  it("passes a duplicate Second Chance to the next eligible active player", () => {
    const playerStates = createActivePlayerStates();
    playerStates.p1.heldActionCards = [actionCard("sc-held", "second_chance")];
    playerStates.p2.heldActionCards = [actionCard("sc-p2", "second_chance")];
    const round = createTurnRound();
    round.drawPile = [actionCard("sc-drawn", "second_chance")];

    const resolved = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");

    expect(resolved.playerStates.p1.heldActionCards).toEqual([
      actionCard("sc-held", "second_chance"),
    ]);
    expect(resolved.playerStates.p2.heldActionCards).toEqual([
      actionCard("sc-p2", "second_chance"),
    ]);
    expect(resolved.playerStates.p3.heldActionCards).toEqual([
      actionCard("sc-drawn", "second_chance"),
    ]);
    expect(resolved.round.discardPile).toEqual([]);
    expect(resolved.events).toContainEqual(
      expect.objectContaining({
        eventType: "second_chance_passed",
        actorPlayerId: "p1",
        targetPlayerId: "p3",
      }),
    );
  });

  it("discards a duplicate Second Chance when no active player can receive it", () => {
    const playerStates = createActivePlayerStates();
    playerStates.p1.heldActionCards = [actionCard("sc-held", "second_chance")];
    playerStates.p2.status = "stayed";
    playerStates.p3.status = "busted";
    const round = createTurnRound();
    const duplicateSecondChance = actionCard("sc-drawn", "second_chance");
    round.drawPile = [duplicateSecondChance];

    const resolved = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");

    expect(resolved.playerStates.p1.heldActionCards).toEqual([
      actionCard("sc-held", "second_chance"),
    ]);
    expect(resolved.round.discardPile).toEqual([duplicateSecondChance]);
    expect(resolved.events).toContainEqual(
      expect.objectContaining({
        eventType: "second_chance_discarded",
        actorPlayerId: "p1",
        targetPlayerId: null,
      }),
    );
  });

  it("rejects staying during Flip Three", () => {
    const playerStates = createActivePlayerStates();
    const round = createTurnRound();
    round.pendingFlip3 = {
      sourcePlayerId: "p2",
      targetPlayerId: "p1",
      cardsRemaining: 2,
      deferredActionCards: [],
    };

    expect(
      rejectionOf(enginePosition(testPlayers3P, { round, playerStates }), {
        type: "TAKE_TURN",
        action: "stay",
      }),
    ).toBe("InvalidTurn");
  });

  it("rejects resolving an action when none is pending", () => {
    const playerStates = createActivePlayerStates();
    const round = createTurnRound();
    round.pendingAction = null;

    expect(
      rejectionOf(enginePosition(testPlayers3P, { round, playerStates }), {
        type: "RESOLVE_ACTION",
        targetPlayerId: "p2",
      }),
    ).toBe("InvalidAction");
  });

  it("rejects resolving an action with an invalid target", () => {
    const playerStates = createActivePlayerStates();
    const round = createTurnRound();
    round.pendingAction = {
      sourcePlayerId: "p1",
      actionKind: "freeze",
      eligibleTargetIds: ["p2"],
      resume: "turns",
    };

    expect(
      rejectionOf(enginePosition(testPlayers3P, { round, playerStates }), {
        type: "RESOLVE_ACTION",
        targetPlayerId: "p3",
      }),
    ).toBe("InvalidTarget");
  });

  it("advances only once when the current player freezes themselves", () => {
    const playerStates = createActivePlayerStates();
    playerStates.p1.heldActionCards = [actionCard("freeze-self", "freeze")];
    const round = createTurnRound();
    round.phase = "resolving_action";
    round.pendingAction = {
      sourcePlayerId: "p1",
      actionKind: "freeze",
      eligibleTargetIds: ["p1", "p2", "p3"],
      resume: "turns",
    };

    const resolved = resolveAction(testPlayers3P, round, playerStates, "p1");

    expect(resolved.playerStates.p1.status).toBe("frozen");
    expect(resolved.round.activePlayerId).toBe("p2");
    expect(resolved.round.turnSeatIndex).toBe(1);
  });

  it("advances the turn after resolving a pending turn action with no follow-up input", () => {
    const playerStates = createActivePlayerStates();
    playerStates.p1.heldActionCards = [actionCard("freeze", "freeze")];
    const round = createTurnRound();
    round.phase = "resolving_action";
    round.pendingAction = {
      sourcePlayerId: "p1",
      actionKind: "freeze",
      eligibleTargetIds: ["p2", "p3"],
      resume: "turns",
    };

    const resolved = resolveAction(testPlayers3P, round, playerStates, "p2");

    expect(resolved.playerStates.p2.status).toBe("frozen");
    expect(resolved.round.pendingAction).toBeNull();
    expect(resolved.round.pendingFlip3).toBeNull();
    expect(resolved.round.activePlayerId).toBe("p3");
    expect(resolved.round.turnSeatIndex).toBe(2);
  });

  it("reshuffles the discard pile when the draw pile is empty", () => {
    const round = createTurnRound();
    round.discardPile = [numberCard("a", 4), numberCard("b", 5)];

    const resolved = takeTurn(testPlayers3P, round, createActivePlayerStates(), "p1", "hit");

    expect(resolved.round.discardPile).toEqual([]);
    expect(
      [...resolved.round.drawPile, ...(resolved.playerStates.p1?.numberCards ?? [])]
        .map((card) => card.id)
        .toSorted(),
    ).toEqual(["a", "b"]);
    expect(resolved.round.phase).toBe("player_turns");
  });

  it("rejects a draw when every card is in front of a player", () => {
    const position = enginePosition(testPlayers3P, {
      round: createTurnRound(),
      playerStates: createActivePlayerStates(),
    });

    expect(rejectionOf(position, { type: "TAKE_TURN", action: "hit" })).toBe("DeckExhausted");
  });
});
