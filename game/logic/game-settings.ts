export type GameSettings = {
  targetScore: number;
  maxNumberCardValue: number;
};

export type GameSettingsSnapshot = GameSettings & {
  numberCardRange: {
    min: 0;
    max: number;
  };
  modifierRange: {
    min: 2;
    max: number;
    includesX2: true;
  };
  modeLabel: string;
};

export const DEFAULT_GAME_SETTINGS = {
  targetScore: 200,
  maxNumberCardValue: 12,
} satisfies GameSettings;

export const GAME_SETTING_PRESETS = [
  {
    id: "classic",
    label: "Classic",
    helper: "Official baseline. Best for 2-4 players.",
    recommendedPlayerRange: "2-4",
    settings: {
      targetScore: 200,
      maxNumberCardValue: 12,
    },
  },
  {
    id: "extended",
    label: "Extended",
    helper: "Better for 4-5 players. More cards and a slightly longer match.",
    recommendedPlayerRange: "4-5",
    settings: {
      targetScore: 250,
      maxNumberCardValue: 14,
    },
  },
  {
    id: "big-table",
    label: "Big Table",
    helper: "Better for 6+ players. Larger deck, higher ceiling, longer match.",
    recommendedPlayerRange: "6+",
    settings: {
      targetScore: 300,
      maxNumberCardValue: 16,
    },
  },
] as const;

export const TARGET_SCORE_OPTIONS = [200, 250, 300, 400, 500] as const;
export const MAX_NUMBER_CARD_OPTIONS = [12, 14, 16, 18, 20] as const;

export function modifierMaxForSettings(settings: Pick<GameSettings, "maxNumberCardValue">) {
  return settings.maxNumberCardValue - 2;
}

export function recommendedPresetForPlayerCount(playerCount: number) {
  if (playerCount <= 4) {
    return "classic";
  }
  if (playerCount <= 5) {
    return "extended";
  }
  return "big-table";
}
