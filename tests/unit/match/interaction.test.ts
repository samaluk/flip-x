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
  expect(interact({ kind: "points", version: 0, value: 250 }, false)).toEqual({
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

it("sends a seat request instead of creating another lobby from an invite", () => {
  const fields = { players: [], session: "browser", name: "  Val  ", color: "cyan" } as const;
  expect(setupScreen(fields)).toMatchObject({
    form: "seat",
    create: null,
    join: null,
    seat: { type: "JOIN", playerName: "Val", playerColorId: "cyan" },
  });
  expect(setupScreen({ ...fields, name: " " })).toMatchObject({
    disabled: true,
    seat: null,
    issue: "empty",
  });
});
