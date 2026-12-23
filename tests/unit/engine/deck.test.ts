import { Effect, Random } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { executeCommand } from "@/game/engine/engine";
import { enginePosition } from "@/tests/builders/engine";
import { testPlayers2P } from "@/tests/builders/round-runtime";
import shuffles from "../../fixtures/seeded-matches/shuffles.json";

function dealShuffled(maxNumberCardValue: number, seed: { high: number; low: number }) {
  const words = [seed.high, seed.low];
  const random = {
    nextIntUnsafe: () => 0,
    nextDoubleUnsafe: () => (words.shift() ?? 0) / 2 ** 32,
  };
  const position = enginePosition(testPlayers2P, {
    match: { status: "setup", maxNumberCardValue },
  });
  const { round, playerStates } = Effect.runSync(
    executeCommand(position, { type: "START_MATCH" }).pipe(
      Effect.provideService(Random.Random, random),
    ),
  );
  const dealt = Object.values(playerStates).flatMap((state) => [
    ...state.numberCards,
    ...state.modifierCards,
    ...state.heldActionCards,
    ...state.receivedActionCards,
  ]);
  return { drawPile: round.drawPile, cards: [...dealt, ...round.discardPile, ...round.drawPile] };
}

describe("deck", () => {
  it.each([
    { maxNumberCardValue: 12, size: 94, modifiers: [10, 2, 4, 6, 8, "x2"] },
    { maxNumberCardValue: 14, size: 122, modifiers: [10, 12, 2, 4, 6, 8, "x2"] },
    { maxNumberCardValue: 20, size: 230, modifiers: [10, 12, 14, 16, 18, 2, 4, 6, 8, "x2"] },
  ])("builds $size cards for numbers up to $maxNumberCardValue", (expected) => {
    const { cards } = dealShuffled(expected.maxNumberCardValue, { high: 1, low: 2 });
    const numbers = cards.filter((card) => card.type === "number");

    expect(new Set(cards.map((card) => card.id)).size).toBe(expected.size);
    expect(cards).toHaveLength(expected.size);
    expect(numbers.filter((card) => card.numberValue === 0)).toHaveLength(1);
    for (let value = 1; value <= expected.maxNumberCardValue; value += 1) {
      expect(numbers.filter((card) => card.numberValue === value)).toHaveLength(value);
    }
    expect(
      cards
        .filter((card) => card.type === "modifier")
        .map((card) => card.modifierValue)
        .toSorted(),
    ).toEqual(expected.modifiers);
    for (const actionKind of ["flip_three", "freeze", "second_chance"]) {
      expect(
        cards.filter((card) => card.type === "action" && card.actionKind === actionKind),
      ).toHaveLength(3);
    }
  });

  it.each(shuffles)("shuffles seed $high/$low like the recorded baseline", (recorded) => {
    const { drawPile } = dealShuffled(recorded.maxNumberCardValue, recorded);
    const expected = recorded.cardIds.split(" ").slice(-drawPile.length);

    expect(drawPile.length).toBeGreaterThan(80);
    expect(drawPile.map((card) => card.id)).toEqual(expected);
  });
});
