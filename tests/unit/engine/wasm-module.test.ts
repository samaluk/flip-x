import { describe, expect, it } from "vite-plus/test";

import { ENGINE_SOURCE_HASH } from "@/game/engine/_generated/wasm";
import { callEngine } from "@/game/logic/wasm-module";
import { engineSourceHash } from "../../../scripts/engine-sources.mjs";
import { numberCard } from "@/tests/builders/cards";
import { playerRoundState } from "@/tests/builders/player-round-state";

const scoreRequest = (numberCards: unknown) => ({
  score: { hands: [{ ...playerRoundState({ playerId: "p1" }), numberCards }] },
});

describe("engine module", () => {
  it("was built from the committed Blood sources and toolchain", () => {
    expect(ENGINE_SOURCE_HASH, "run `pnpm exec vp run engine:build`").toBe(engineSourceHash());
  });

  it("reports malformed requests instead of trapping", () => {
    expect(callEngine({ unknown: {} })).toHaveProperty("malformed");
    expect(callEngine(scoreRequest([numberCard("half", 1.5)]))).toHaveProperty("malformed");
  });

  it("recovers with a fresh instance after a trap", () => {
    const overflowing = [numberCard("a", 2 ** 53), numberCard("b", 2 ** 53)];
    const many = Array.from({ length: 1200 }, () => overflowing).flat();

    expect(() => callEngine(scoreRequest(many))).toThrow(WebAssembly.RuntimeError);
    expect(callEngine(scoreRequest([numberCard("a", 3)]))).toMatchObject({
      scored: { scores: [{ playerId: "p1", breakdown: { finalRoundScore: 3 } }] },
    });
  });

  it("returns responses larger than the first buffer", () => {
    const cards = Array.from({ length: 1500 }, (_, index) => ({
      ...numberCard(`é${index}`.padEnd(60, "·"), index),
    }));
    const response = callEngine({
      execute: {
        command: { type: "START_MATCH" },
        drawPile: cards,
        game: {
          status: "setup",
          hostPlayerId: "p1",
          winnerPlayerId: null,
          dealerSeat: 0,
          currentRoundNumber: 0,
          targetScore: 200,
          maxNumberCardValue: 12,
        },
        players: [
          { playerId: "p1", seatIndex: 0, totalScore: 0 },
          { playerId: "p2", seatIndex: 1, totalScore: 0 },
        ],
        viewerPlayerId: "p1",
        hands: [],
        round: null,
        seed: { high: 0, low: 0 },
      },
    });

    expect(response).toMatchObject({ accepted: { round: { drawPile: cards.slice(2) } } });
  });
});
