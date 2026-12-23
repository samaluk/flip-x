import { describe, expect, it } from "vite-plus/test";

import {
  buildGameSettingsSnapshot,
  gameSettingsEqual,
  normalizeAndValidateGameSettings,
  recommendedPresetForPlayerCount,
  settingsFromMatch,
} from "@/game/logic/game-settings";

describe("game settings", () => {
  it("rejects invalid game settings", () => {
    expect(() => normalizeAndValidateGameSettings({ targetScore: 199 })).toThrow();
    expect(() => normalizeAndValidateGameSettings({ maxNumberCardValue: 10 })).toThrow();
    expect(() => normalizeAndValidateGameSettings({ maxNumberCardValue: 13 })).toThrow();
  });

  it("normalizes missing settings to the classic defaults", () => {
    expect(normalizeAndValidateGameSettings({})).toEqual({
      targetScore: 200,
      maxNumberCardValue: 12,
    });
    expect(settingsFromMatch({ targetScore: 250 })).toEqual({
      targetScore: 250,
      maxNumberCardValue: 12,
    });
  });

  it("builds player-facing settings snapshots from the configured deck range", () => {
    expect(buildGameSettingsSnapshot({ targetScore: 300, maxNumberCardValue: 16 })).toEqual({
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

  it("compares game settings by stable rule fields", () => {
    expect(
      gameSettingsEqual(
        { targetScore: 200, maxNumberCardValue: 12 },
        { targetScore: 200, maxNumberCardValue: 12 },
      ),
    ).toBe(true);
    expect(
      gameSettingsEqual(
        { targetScore: 200, maxNumberCardValue: 12 },
        { targetScore: 250, maxNumberCardValue: 12 },
      ),
    ).toBe(false);
  });
});
