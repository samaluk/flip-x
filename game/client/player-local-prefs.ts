import * as Schema from "effect/Schema";
import { callEngine } from "@/game/logic/wasm-module";
import { isPlayerColorId, type PlayerColorId } from "@/shared/lib/player-colors";

export const PLAYER_NAME_STORAGE_KEY = "flip-x_player_name";
export const PLAYER_COLOR_STORAGE_KEY = "flip-x_player_color";

const decode = Schema.decodeUnknownSync(
  Schema.Struct({
    preferences: Schema.Struct({ name: Schema.String, color: Schema.String }),
  }),
);

export function playerPreferences(raw?: string) {
  const {
    preferences: { name, color },
  } = decode(callEngine({ preferences: { color: raw } }));
  if (!isPlayerColorId(color)) throw new Error("Invalid player preference from Blood");
  return { name, color };
}

export function deserializePlayerColorId(raw: string): PlayerColorId {
  return playerPreferences(raw).color;
}
