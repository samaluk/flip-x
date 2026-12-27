import { expect, it } from "vite-plus/test";

import { setupScreen, updateHome } from "@/game/client/setup";
import { MatchTable } from "@/tests/builders/match-table";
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
  const conflict = {
    kind: "finish",
    revision: start.revision,
    reason: "PlayerColorAlreadyTaken",
    color: "mint",
  } as const;
  const refreshed = updateHome(current, conflict);
  expect(refreshed.used).toEqual(["cyan", "mint"]);
  expect(updateHome(refreshed, found)).toEqual(refreshed);
  expect(
    updateHome(refreshed, { ...found, revision: refreshed.revision, used: undefined }),
  ).toEqual(refreshed);
  expect(
    updateHome(refreshed, { ...found, revision: refreshed.revision, used: ["mint"] }).used,
  ).toEqual(["mint"]);
  expect(updateHome(closed, conflict)).toEqual(closed);
  const changed = updateHome(current, { kind: "code", code: "DCBA" });
  expect(updateHome(changed, conflict)).toEqual(changed);
  expect(updateHome(changed, found)).toEqual(changed);
  const reopened = updateHome(changed, { kind: "code", code: "ABCD" });
  expect(updateHome(reopened, conflict)).toEqual(reopened);
  expect(updateHome(reopened, found)).toEqual(reopened);
});

it("keeps a rejected color out of the next join even before the first lookup", () => {
  const home = updateHome(undefined, { kind: "init", code: "C0DE" });
  const rejected = updateHome(home, {
    kind: "finish",
    revision: home.revision,
    reason: "PlayerColorAlreadyTaken",
    color: "cyan",
  });
  const input = { ...rejected, name: "Ada", session: "browser", color: "cyan" } as const;
  expect(setupScreen({ ...input, code: " C0DE " })).toMatchObject({
    lookup: "C0DE",
    join: { lobbyCode: "C0DE", playerColorId: "mint" },
    disabled: false,
  });
  expect(setupScreen({ ...input, code: "B0AT" }).join?.playerColorId).toBe("cyan");
});

it("emits no join or seat request after the last color is taken", () => {
  const table = MatchTable.open(...Array.from({ length: 20 }, (_, i) => `Player ${i}`));
  const { players, permissions } = table.seenBy("Visitor");
  const used = players.slice(1).map((player) => player.colorId!);
  const player = { name: "Ada", session: "browser", color: "cyan" } as const;
  const code = "ABCD";
  const found = { kind: "found", code, revision: 0, used } as const;
  const home = updateHome(updateHome(undefined, { kind: "init", code }), found);
  expect(setupScreen({ ...home, ...player, code }).join?.playerColorId).toBe("cyan");
  const full = updateHome(home, {
    kind: "finish",
    revision: 0,
    reason: "PlayerColorAlreadyTaken",
    color: "cyan",
  });
  const blocked = { disabled: true, selectedColorId: null, join: null, seat: null, create: null };
  expect(setupScreen({ ...full, ...player, code })).toMatchObject(blocked);
  expect(updateHome(full, found)).toEqual(full);
  expect(setupScreen({ ...player, players })).toMatchObject(blocked);
  expect(permissions?.join).toBe("PlayerColorAlreadyTaken");
  expect(table.seenBy("Player 0").permissions?.join).toBeNull();
  const refreshed = updateHome(full, { ...found, revision: full.revision });
  expect(setupScreen({ ...refreshed, ...player, code }).join?.playerColorId).toBe("cyan");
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
