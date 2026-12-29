import { describe, expect, it } from "vite-plus/test";

import { playerPreferences, deserializePlayerColorId } from "@/game/client/player-local-prefs";

import { setupScreen } from "@/game/client/setup";
import type { PlayerColorId } from "@/shared/lib/player-colors";
const resolvePlayerColorId = (color: PlayerColorId, used: string[]) =>
  setupScreen({ color, used, session: "session", name: "Ada" }).selectedColorId;

describe("player-local-prefs", () => {
  it("starts with an empty name and the first palette color", () => {
    expect(playerPreferences()).toEqual({ name: "", color: "cyan" });
  });

  describe("deserializePlayerColorId", () => {
    it("returns stored color when valid", () => {
      expect(deserializePlayerColorId("fuchsia")).toBe("fuchsia");
    });

    it("falls back to default when invalid", () => {
      expect(deserializePlayerColorId("not-a-color")).toBe("cyan");
    });
  });

  describe("resolvePlayerColorId", () => {
    it("keeps color when not used", () => {
      expect(resolvePlayerColorId("cyan", [])).toBe("cyan");
      expect(resolvePlayerColorId("fuchsia", ["cyan"])).toBe("fuchsia");
    });

    it("picks first available when color is taken", () => {
      expect(resolvePlayerColorId("cyan", ["cyan"])).not.toBe("cyan");
    });
  });
});
