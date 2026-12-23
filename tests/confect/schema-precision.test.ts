import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { DeterministicStartOptions } from "@/confect/deterministic-schema";
import { CardValue } from "@/game/logic/card-types";

describe("Confect schema precision", () => {
  it("decodes valid card variants", async () => {
    await expect(
      Schema.decodeUnknownPromise(CardValue)({
        id: "n7",
        type: "number",
        label: "7",
        numberValue: 7,
      }),
    ).resolves.toMatchObject({ type: "number", numberValue: 7 });

    await expect(
      Schema.decodeUnknownPromise(CardValue)({
        id: "m2",
        type: "modifier",
        label: "+2",
        modifierValue: 2,
      }),
    ).resolves.toMatchObject({ type: "modifier", modifierValue: 2 });

    await expect(
      Schema.decodeUnknownPromise(CardValue)({
        id: "a1",
        type: "action",
        label: "freeze",
        actionKind: "freeze",
      }),
    ).resolves.toMatchObject({ type: "action", actionKind: "freeze" });
  });

  it("rejects invalid card shapes", async () => {
    await expect(
      Schema.decodeUnknownPromise(CardValue)({
        id: "bad",
        type: "number",
        label: "7",
        modifierValue: 2,
      }),
    ).rejects.toThrow();

    await expect(
      Schema.decodeUnknownPromise(CardValue)({
        id: "bad-modifier",
        type: "modifier",
        label: "+3",
        modifierValue: 3,
      }),
    ).rejects.toThrow();
  });

  it.each([1.5, -1, 1001])(
    "rejects a stacked deck with a number card of %s",
    async (numberValue) => {
      await expect(
        Schema.decodeUnknownPromise(DeterministicStartOptions)({
          roundSeed: { drawPile: [{ id: "n", type: "number", label: "n", numberValue }] },
        }),
      ).rejects.toThrow();
    },
  );

  it.each([
    { title: "an empty stacked deck", ids: [] },
    { title: "repeated card ids", ids: ["same", "same"] },
  ])("rejects $title", async ({ ids }) => {
    const drawPile = ids.map((id) => ({ id, type: "number", label: "1", numberValue: 1 }));

    await expect(
      Schema.decodeUnknownPromise(DeterministicStartOptions)({ roundSeed: { drawPile } }),
    ).rejects.toThrow();
  });
});
