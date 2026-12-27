import { expect, it } from "vite-plus/test";

import { setupScreen, updateHome } from "@/game/client/setup";
import { interact } from "@/game/client/screen";

it("ignores a lobby lookup after cancellation, a code change or a color conflict", () => {
  const start = updateHome(undefined, { kind: "init", code: "ABCD" });
  const found = { kind: "found", code: "ABCD", revision: start.revision, used: ["cyan"] } as const;
  const player = { name: "Ada", session: "browser", color: "cyan" } as const;
  const current = updateHome(start, found);
  expect(setupScreen({ ...player, ...current, code: "ABCD" }).selectedColorId).toBe("mint");
  expect(setupScreen({ ...player, ...current, code: "DCBA" }).selectedColorId).toBe("cyan");
  const closed = updateHome(current, { kind: "cancel" });
  expect(updateHome(closed, found)).toEqual(closed);
  const refreshed = updateHome(start, { kind: "finish", reason: "PlayerColorAlreadyTaken" });
  expect(updateHome(refreshed, found)).toEqual(refreshed);
});

it("issues one command at a time across different controls on the same table", () => {
  expect(interact({ kind: "settings", version: 0, patch: { targetScore: 250 } }, false)).toEqual({
    type: "UPDATE_SETTINGS",
    expectedVersion: 0,
    patch: { targetScore: 250 },
  });
  expect(interact({ kind: "start", version: 0 }, true)).toBeNull();
  expect(interact({ kind: "start", version: 1 }, false)).toEqual({
    type: "START_MATCH",
    expectedVersion: 1,
  });
  expect(interact({ kind: "target", version: 3, target: "guest" }, true)).toBeNull();
});
