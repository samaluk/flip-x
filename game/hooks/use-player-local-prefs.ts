"use client";

import { useLocalStorage } from "usehooks-ts";

import {
  playerPreferences,
  deserializePlayerColorId,
  PLAYER_COLOR_STORAGE_KEY,
  PLAYER_NAME_STORAGE_KEY,
} from "@/game/client/player-local-prefs";
import type { PlayerColorId } from "@/shared/lib/player-colors";

const defaults = playerPreferences();
const SSR_LOCAL_STORAGE_OPTIONS = { initializeWithValue: false } as const;

export function usePlayerLocalPrefs() {
  const [name, setName] = useLocalStorage(
    PLAYER_NAME_STORAGE_KEY,
    defaults.name,
    SSR_LOCAL_STORAGE_OPTIONS,
  );
  const [colorId, setColorId] = useLocalStorage<PlayerColorId>(
    PLAYER_COLOR_STORAGE_KEY,
    defaults.color,
    {
      ...SSR_LOCAL_STORAGE_OPTIONS,
      serializer: (value) => value,
      deserializer: deserializePlayerColorId,
    },
  );

  return { name, setName, colorId, setColorId };
}
