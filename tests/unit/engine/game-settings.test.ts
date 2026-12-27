import { describe, expect, it } from "vite-plus/test";
import { recommendedPresetForPlayerCount } from "@/game/logic/game-settings";
import { MatchTable } from "@/tests/builders/match-table";

describe("game settings", () => {
  const update = (patch: { targetScore?: number; maxNumberCardValue?: number }) =>
    ({ type: "UPDATE_SETTINGS", expectedVersion: 0, patch }) as const;
  it("rejects invalid game settings", () => {
    const table = MatchTable.open();
    for (const patch of [
      { targetScore: 199 },
      { targetScore: 200.5 },
      { maxNumberCardValue: 10 },
      { maxNumberCardValue: 13 },
      { maxNumberCardValue: 14.5 },
    ]) {
      expect(table.rejection("Host", update(patch))).toBe("InvalidGameSettings");
    }
  });
  it("keeps defaults and version on a no-op patch", () => {
    const table = MatchTable.open();
    expect(table.send("Host", update({}))).toMatchObject({
      version: 0,
      settings: { targetScore: 200, maxNumberCardValue: 12 },
    });
    expect(table.send("Host", update({ targetScore: 250 }))).toMatchObject({
      version: 1,
      settings: { targetScore: 250, maxNumberCardValue: 12 },
    });
  });
  it("builds player-facing settings snapshots from the configured deck range", () => {
    expect(
      MatchTable.open().send("Host", update({ targetScore: 300, maxNumberCardValue: 16 })).settings,
    ).toEqual({
      targetScore: 300,
      maxNumberCardValue: 16,
      numberCardRange: { min: 0, max: 16 },
      modifierRange: { min: 2, max: 14, includesX2: true },
      modeLabel: "Big Table",
    });
  });

  it("recommends presets by table size", () => {
    expect(recommendedPresetForPlayerCount(2)).toBe("classic");
    expect(recommendedPresetForPlayerCount(5)).toBe("extended");
    expect(recommendedPresetForPlayerCount(6)).toBe("big-table");
  });
});
