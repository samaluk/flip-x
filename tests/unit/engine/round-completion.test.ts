import { describe, expect, it } from "vite-plus/test";

import { scoreHands } from "@/game/engine/engine";
import type { PlayerRoundState } from "@/game/logic/round-state";
import { actionCard, modifierCard, numberCard } from "@/tests/builders/cards";
import { accept, enginePosition, rejectionOf } from "@/tests/builders/engine";
import { playerRoundState } from "@/tests/builders/player-round-state";
import { createRoundRuntime, createTurnRound, testPlayers2P } from "@/tests/builders/round-runtime";

function lastPlayerStays(
  totals: [number, number],
  hands: [Partial<PlayerRoundState>, Partial<PlayerRoundState>],
) {
  const players = totals.map((totalScore, seatIndex) => ({
    playerId: `p${seatIndex + 1}`,
    seatIndex,
    totalScore,
  }));
  return accept(
    enginePosition(players, {
      round: createTurnRound(),
      playerStates: {
        p1: playerRoundState({ playerId: "p1", ...hands[0] }),
        p2: playerRoundState({ playerId: "p2", status: "stayed", ...hands[1] }),
      },
    }),
    { type: "TAKE_TURN", action: "stay" },
  );
}

const scoring = (value: number) => ({
  numberCards: [numberCard(`n${value}`, value)],
  pointsAtRisk: value,
});

describe("round completion", () => {
  it("carries scores forward and completes the match for the unique leader", () => {
    const outcome = lastPlayerStays([195, 180], [scoring(10), scoring(9)]);

    expect(outcome.match).toMatchObject({ status: "completed", winnerPlayerId: "p1" });
    expect(outcome.players.map((player) => player.totalScore)).toEqual([205, 189]);
    expect(outcome.round.phase).toBe("completed");
  });

  it("keeps playing when the leaders tie at the target", () => {
    const outcome = lastPlayerStays([190, 189], [scoring(10), scoring(11)]);

    expect(outcome.match).toMatchObject({ status: "in_progress", winnerPlayerId: null });
    expect(outcome.players.map((player) => player.totalScore)).toEqual([200, 200]);
  });

  it("gives a busted player nothing even when a stored row lacks its bust card", () => {
    const outcome = lastPlayerStays([0, 50], [scoring(4), { ...scoring(9), status: "busted" }]);

    expect(outcome.players.map((player) => player.totalScore)).toEqual([4, 50]);
    expect(outcome.playerStates.p2).toMatchObject({ roundScore: 0, status: "completed" });
  });

  it("rotates the dealer and ignores the previous round when the next round starts", () => {
    const { round, match } = accept(
      enginePosition(
        [
          { playerId: "p1", seatIndex: 0 },
          { playerId: "p2", seatIndex: 1 },
        ],
        {
          match: { dealerSeat: 1, currentRoundNumber: 4 },
          round: createRoundRuntime({ phase: "completed" }),
        },
      ),
      { type: "START_NEXT_ROUND", drawPile: [numberCard("a", 3), numberCard("b", 5)] },
    );

    expect(match).toMatchObject({ dealerSeat: 0, currentRoundNumber: 5 });
    expect(round).toMatchObject({ roundNumber: 5, activePlayerId: "p1", phase: "player_turns" });
  });

  it("carries the draw pile over and discards every hand", () => {
    const [bust, second] = [numberCard("bust", 9), actionCard("second", "second_chance")];
    const { round, playerStates } = accept(
      enginePosition(testPlayers2P, {
        round: createRoundRuntime({
          phase: "completed",
          drawPile: [numberCard("a", 1), numberCard("b", 2), numberCard("c", 3)],
          discardPile: [bust],
        }),
        playerStates: {
          p1: playerRoundState({
            playerId: "p1",
            status: "completed",
            numberCards: [numberCard("hand", 9)],
            bustCard: bust,
          }),
          p2: playerRoundState({
            playerId: "p2",
            status: "completed",
            modifierCards: [modifierCard("plus", 4)],
            heldActionCards: [second],
            receivedActionCards: [actionCard("freeze", "freeze")],
          }),
        },
      }),
      { type: "START_NEXT_ROUND" },
    );

    expect(playerStates.p2?.numberCards).toEqual([numberCard("a", 1)]);
    expect(playerStates.p1?.numberCards).toEqual([numberCard("b", 2)]);
    expect(round.drawPile).toEqual([numberCard("c", 3)]);
    expect(round.discardPile.map((card) => card.id)).toEqual([
      "bust",
      "hand",
      "plus",
      "second",
      "freeze",
    ]);
  });

  it("rejects starting the next round while one is in play", () => {
    expect(
      rejectionOf(enginePosition(testPlayers2P, { round: createTurnRound() }), {
        type: "START_NEXT_ROUND",
      }),
    ).toBe("InvalidMatchState");
  });

  it.each([
    { reason: "NotHost", viewerPlayerId: "p2", players: 2 },
    { reason: "PlayerNotJoined", viewerPlayerId: null, players: 2 },
    { reason: "InsufficientPlayers", viewerPlayerId: "p1", players: 1 },
  ])("rejects starting a match with $reason", ({ reason, viewerPlayerId, players }) => {
    const seated = [
      { playerId: "p1", seatIndex: 0 },
      { playerId: "p2", seatIndex: 1 },
    ].slice(0, players);

    expect(
      rejectionOf(enginePosition(seated, { viewerPlayerId, match: { status: "setup" } }), {
        type: "START_MATCH",
        drawPile: [],
      }),
    ).toBe(reason);
  });
});

describe("scoreHands", () => {
  const numberCards = [numberCard("a", 11), numberCard("b", 5), numberCard("c", 12)];
  const modifierCards = [modifierCard("x", "x2"), modifierCard("d", 4)];

  it("applies x2 before the additive modifiers and the Flip 7 bonus", () => {
    const hand = playerRoundState({ playerId: "p1", numberCards, modifierCards, hasFlip7: true });

    expect(scoreHands([hand]).p1).toEqual({
      numberCardTotal: 28,
      multiplierApplied: true,
      multipliedTotal: 56,
      additiveModifierTotal: 4,
      flip7Bonus: 15,
      finalRoundScore: 75,
    });
  });

  it("scores zero once a hand has a bust card", () => {
    const bustCard = numberCard("bust", 5);
    const hand = playerRoundState({ playerId: "p1", numberCards, modifierCards, bustCard });

    expect(scoreHands([hand]).p1).toMatchObject({ numberCardTotal: 0, finalRoundScore: 0 });
  });
});
