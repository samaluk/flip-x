import { describe, expect, it } from "vite-plus/test";

import { actionCard, numberCard, modifierCard } from "@/tests/builders/cards";
import { activePlayerHitsDuplicateSeven } from "@/tests/builders/duplicate-seven-hit";
import { resolveAction, takeTurn } from "@/tests/builders/engine";
import {
  createTurnRound,
  createActivePlayerStates,
  testPlayers3P,
} from "@/tests/builders/round-runtime";

type TakeTurnResolved = ReturnType<typeof takeTurn>;

describe("flip three", () => {
  it("keeps the Flip Three target on turn until all required cards are drawn", () => {
    const playerStates = createActivePlayerStates();
    const round = createTurnRound();
    round.pendingFlip3 = {
      sourcePlayerId: "p2",
      targetPlayerId: "p1",
      cardsRemaining: 3,
      deferredActionCards: [],
    };
    round.drawPile = [numberCard("n2", 2), numberCard("spare", 3)];

    const resolved = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");

    expect(resolved.round.activePlayerId).toBe("p1");
    expect(resolved.round.pendingFlip3?.cardsRemaining).toBe(2);
    expect(resolved.events.map((event) => event.eventType)).toEqual(["flip3_hit", "number_drawn"]);
  });

  it("moves the active turn to the target after resolving a targeted Flip Three", () => {
    const playerStates = createActivePlayerStates();
    playerStates.p1.heldActionCards = [actionCard("flip3", "flip_three")];
    const round = createTurnRound();
    round.phase = "resolving_action";
    round.drawPile = [numberCard("spare", 3)];
    round.pendingAction = {
      sourcePlayerId: "p1",
      actionKind: "flip_three",
      eligibleTargetIds: ["p1", "p2", "p3"],
      resume: "turns",
    };

    const resolved = resolveAction(testPlayers3P, round, playerStates, "p2");

    expect(resolved.round.pendingFlip3).toMatchObject({
      sourcePlayerId: "p1",
      targetPlayerId: "p2",
      cardsRemaining: 3,
    });
    expect(resolved.round.activePlayerId).toBe("p2");
    expect(resolved.round.turnSeatIndex).toBe(1);
  });

  it("completes Flip Three on the last required draw and advances the turn", () => {
    const playerStates = createActivePlayerStates();
    const round = createTurnRound();
    round.pendingFlip3 = {
      sourcePlayerId: "p2",
      targetPlayerId: "p1",
      cardsRemaining: 1,
      deferredActionCards: [],
    };
    round.drawPile = [modifierCard("m2", 2)];

    const resolved = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");

    expect(resolved.round.pendingFlip3).toBeNull();
    expect(resolved.round.activePlayerId).toBe("p3");
    expect(resolved.events.some((event) => event.eventType === "flip3_completed")).toBe(true);
  });

  it("advances from the original Flip Three player after a different target draws", () => {
    const playerStates = createActivePlayerStates();
    const round = createTurnRound();
    round.activePlayerId = "p3";
    round.turnSeatIndex = 2;
    round.pendingFlip3 = {
      sourcePlayerId: "p1",
      targetPlayerId: "p3",
      cardsRemaining: 1,
      deferredActionCards: [],
    };
    round.drawPile = [numberCard("n2", 2)];

    const resolved = takeTurn(testPlayers3P, round, playerStates, "p3", "hit");

    expect(resolved.round.pendingFlip3).toBeNull();
    expect(resolved.round.activePlayerId).toBe("p2");
    expect(resolved.round.turnSeatIndex).toBe(1);
  });

  it("clears Flip Three when the target busts", () => {
    const { playerStates, round } = activePlayerHitsDuplicateSeven();
    round.pendingFlip3 = {
      sourcePlayerId: "p2",
      targetPlayerId: "p1",
      cardsRemaining: 2,
      deferredActionCards: [actionCard("queued-freeze", "freeze")],
    };
    playerStates.p1.heldActionCards = [actionCard("queued-freeze", "freeze")];

    const resolved = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");

    expect(resolved.playerStates.p1.status).toBe("busted");
    expect(resolved.round.pendingFlip3).toBeNull();
    expect(resolved.playerStates.p1.heldActionCards).toHaveLength(0);
    expect(resolved.round.activePlayerId).toBe("p3");
  });

  it("clears Flip Three immediately when the target hits Flip 7", () => {
    const playerStates = createActivePlayerStates();
    playerStates.p1.numberCards = [
      numberCard("n1", 1),
      numberCard("n2", 2),
      numberCard("n3", 3),
      numberCard("n4", 4),
      numberCard("n5", 5),
      numberCard("n6", 6),
    ];
    const round = createTurnRound();
    round.pendingFlip3 = {
      sourcePlayerId: "p2",
      targetPlayerId: "p1",
      cardsRemaining: 2,
      deferredActionCards: [actionCard("queued-flip3", "flip_three")],
    };
    playerStates.p1.heldActionCards = [actionCard("queued-flip3", "flip_three")];
    round.drawPile = [numberCard("n7", 7)];

    const resolved = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");

    expect(resolved.round).toMatchObject({ phase: "completed", endedBy: "flip7" });
    expect(resolved.scoreBreakdowns?.p1).toMatchObject({ flip7Bonus: 15, finalRoundScore: 43 });
    expect(resolved.round.pendingFlip3).toBeNull();
    expect(resolved.playerStates.p1.heldActionCards).toHaveLength(0);
  });

  it.each([
    {
      title: "freeze",
      id: "freeze-1" as const,
      actionKind: "freeze" as const,
      assertExtra: (resolved: TakeTurnResolved) => {
        expect(resolved.playerStates.p1.heldActionCards).toEqual([
          actionCard("freeze-1", "freeze"),
        ]);
        expect(resolved.events.some((event) => event.eventType === "deferred_action")).toBe(true);
      },
    },
    {
      title: "nested Flip Three",
      id: "flip3-1" as const,
      actionKind: "flip_three" as const,
      assertExtra: (resolved: TakeTurnResolved) => {
        expect(resolved.events.some((event) => event.eventType === "flip3_completed")).toBe(true);
      },
    },
  ])(
    "defers %s drawn during Flip Three until the sequence completes",
    ({ id, actionKind, assertExtra }) => {
      const playerStates = createActivePlayerStates();
      const round = createTurnRound();
      round.pendingFlip3 = {
        sourcePlayerId: "p2",
        targetPlayerId: "p1",
        cardsRemaining: 1,
        deferredActionCards: [],
      };
      round.drawPile = [actionCard(id, actionKind)];

      const resolved = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");

      expect(resolved.round.pendingFlip3).toBeNull();
      expect(resolved.round.pendingAction).toMatchObject({
        sourcePlayerId: "p1",
        actionKind,
      });
      assertExtra(resolved);
    },
  );

  it("preserves a nested Flip Three that auto-resolves to a single active target", () => {
    const playerStates = createActivePlayerStates();
    playerStates.p2.status = "stayed";
    playerStates.p3.status = "stayed";
    const round = createTurnRound();
    round.pendingFlip3 = {
      sourcePlayerId: "p2",
      targetPlayerId: "p1",
      cardsRemaining: 1,
      deferredActionCards: [],
    };
    round.drawPile = [actionCard("flip3-self", "flip_three"), numberCard("spare", 3)];

    const resolved = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");

    expect(resolved.round.pendingFlip3).toMatchObject({
      sourcePlayerId: "p1",
      targetPlayerId: "p1",
      cardsRemaining: 3,
    });
  });

  it("resolves both set-aside actions in draw order", () => {
    const playerStates = createActivePlayerStates();
    const cards = [actionCard("freeze", "freeze"), actionCard("flip3", "flip_three")] as const;
    playerStates.p1.heldActionCards = [cards[0]];
    const round = createTurnRound();
    round.pendingFlip3 = {
      sourcePlayerId: "p1",
      targetPlayerId: "p1",
      cardsRemaining: 1,
      deferredActionCards: [cards[0]],
    };
    round.drawPile = [cards[1]];

    const first = takeTurn(testPlayers3P, round, playerStates, "p1", "hit");
    expect(first.round.pendingAction).toMatchObject({ actionKind: "freeze" });

    const second = resolveAction(testPlayers3P, first.round, first.playerStates, "p2");
    expect(second.playerStates.p2?.status).toBe("frozen");
    expect(second.round.pendingAction).toMatchObject({
      sourcePlayerId: "p1",
      actionKind: "flip_three",
      eligibleTargetIds: ["p1", "p3"],
    });

    const frozenSelf = resolveAction(testPlayers3P, first.round, first.playerStates, "p1");
    expect(frozenSelf.playerStates.p1?.heldActionCards).toEqual([]);
    expect(frozenSelf.round.discardPile).toEqual([cards[1]]);
    expect(frozenSelf.round.activePlayerId).toBe("p2");
  });

  it("resolves an earlier set-aside card before one drawn in a nested Flip Three", () => {
    const playerStates = createActivePlayerStates();
    const flip3 = actionCard("p3-flip3", "flip_three");
    playerStates.p3.heldActionCards = [flip3];
    const round = createTurnRound();
    round.activePlayerId = "p3";
    round.pendingFlip3 = {
      sourcePlayerId: "p3",
      targetPlayerId: "p3",
      cardsRemaining: 1,
      deferredActionCards: [flip3],
    };
    round.drawPile = [
      actionCard("p3-freeze", "freeze"),
      actionCard("p2-freeze", "freeze"),
      numberCard("a", 1),
      numberCard("b", 2),
      numberCard("c", 3),
    ];

    let state = takeTurn(testPlayers3P, round, playerStates, "p3", "hit");
    state = resolveAction(testPlayers3P, state.round, state.playerStates, "p2");
    for (let draw = 0; draw < 3; draw += 1) {
      state = takeTurn(testPlayers3P, state.round, state.playerStates, "p2", "hit");
    }

    expect(state.round.pendingAction).toMatchObject({ sourcePlayerId: "p3", actionKind: "freeze" });
    state = resolveAction(testPlayers3P, state.round, state.playerStates, "p1");
    expect(state.round.pendingAction).toMatchObject({ sourcePlayerId: "p2", actionKind: "freeze" });
  });

  it("ends Flip Three early when no cards are left", () => {
    const round = createTurnRound();
    round.pendingFlip3 = {
      sourcePlayerId: "p1",
      targetPlayerId: "p1",
      cardsRemaining: 3,
      deferredActionCards: [],
    };
    round.drawPile = [numberCard("last", 4)];

    const resolved = takeTurn(testPlayers3P, round, createActivePlayerStates(), "p1", "hit");

    expect(resolved.round).toMatchObject({ pendingFlip3: null, activePlayerId: "p2" });
    expect(resolved.events.at(-1)?.eventType).toBe("flip3_completed");
  });
});
