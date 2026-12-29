import { expect, it } from "vite-plus/test";

import { setupScreen, updateHome } from "@/game/client/setup";
import { MatchTable } from "@/tests/builders/match-table";
import { interact } from "@/game/client/screen";
import { appError } from "@/game/logic/failure";

function submitJoin(home: ReturnType<typeof updateHome>, code: string, used: string[]) {
  const pending = updateHome(home, {
    kind: "submit",
    revision: home.revision,
    name: "Ada",
    color: "cyan",
  });
  return updateHome(pending, {
    kind: "found",
    code,
    revision: pending.revision,
    used,
    id: "join",
    matchId: "match",
  });
}

it("ignores a lobby lookup after cancellation, a code change or a color conflict", () => {
  const start = updateHome(undefined, { kind: "init", session: "browser", code: "ABCD" });
  const found = { kind: "found", code: "ABCD", revision: start.revision, used: ["cyan"] } as const;
  const player = { name: "Ada", session: "browser", color: "cyan" } as const;
  const current = updateHome(start, found);
  expect(setupScreen({ ...player, ...current, code: "ABCD" }).selectedColorId).toBe("mint");
  expect(setupScreen({ ...player, ...current, code: "DCBA" }).selectedColorId).toBe("cyan");
  const closed = updateHome(current, { kind: "cancel" });
  expect(updateHome(closed, found)).toEqual(closed);
  const joining = submitJoin(current, "ABCD", ["cyan"]);
  const conflict = {
    kind: "finish",
    revision: joining.revision,
    failure: appError({ _tag: "PlayerColorAlreadyTaken", colorId: "mint" }),
  } as const;
  const refreshed = updateHome(joining, conflict);
  expect(refreshed.used).toEqual(["cyan", "mint"]);
  const settled = { ...refreshed, effects: start.effects };
  expect(updateHome(refreshed, found)).toEqual(settled);
  expect(
    updateHome(refreshed, { ...found, revision: refreshed.revision, used: undefined }),
  ).toEqual(settled);
  expect(
    updateHome(refreshed, { ...found, revision: refreshed.revision, used: ["mint"] }).used,
  ).toEqual(["mint"]);
  expect(updateHome(closed, conflict)).toEqual(closed);
  const changed = updateHome(current, { kind: "context", session: "browser", code: "DCBA" });
  expect(updateHome(changed, conflict)).toEqual(changed);
  expect(updateHome(changed, found)).toEqual(changed);
  const reopened = updateHome(changed, { kind: "context", session: "browser", code: "ABCD" });
  expect(updateHome(reopened, conflict)).toEqual(reopened);
  expect(updateHome(reopened, found)).toEqual(reopened);
});

it("keeps a rejected color out of the next join before the refresh", () => {
  const home = updateHome(undefined, { kind: "init", session: "browser", code: "C0DE" });
  const joining = submitJoin(home, "C0DE", []);
  const rejected = updateHome(joining, {
    kind: "finish",
    revision: joining.revision,
    failure: appError({ _tag: "PlayerColorAlreadyTaken", colorId: "cyan" }),
  });
  expect(rejected.lookup).toBe("C0DE");
  const input = { ...rejected, name: "Ada", session: "browser", color: "cyan" } as const;
  expect(setupScreen({ ...input, code: " C0DE " })).toMatchObject({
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
  const home = updateHome(updateHome(undefined, { kind: "init", session: "browser", code }), found);
  expect(setupScreen({ ...home, ...player, code }).join?.playerColorId).toBe("cyan");
  const joining = submitJoin(home, code, used);
  const full = updateHome(joining, {
    kind: "finish",
    revision: joining.revision,
    failure: appError({ _tag: "PlayerColorAlreadyTaken", colorId: "cyan" }),
  });
  const blocked = { disabled: true, selectedColorId: null, join: null, seat: null, create: null };
  expect(setupScreen({ ...full, ...player, code })).toMatchObject(blocked);
  expect(updateHome(full, found)).toEqual({ ...full, effects: home.effects });
  expect(setupScreen({ ...player, players })).toMatchObject(blocked);
  expect(permissions?.join).toBe("PlayerColorAlreadyTaken");
  expect(table.seenBy("Player 0").permissions?.join).toBeNull();
  const refreshed = updateHome(full, { ...found, revision: full.revision });
  expect(setupScreen({ ...refreshed, ...player, code }).join?.playerColorId).toBe("cyan");
});

it("ignores settings outside the choices rendered by Blood", () => {
  for (const [target, value] of [
    ["max", "250"],
    ["target", "200.0"],
    ["preset", "unknown"],
  ]) {
    expect(interact({ kind: "setting", target, value, version: 0 }, false)).toBeNull();
  }
});

it("issues one command at a time across different controls on the same table", () => {
  expect(interact({ kind: "setting", target: "target", version: 0, value: "250" }, false)).toEqual({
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

it("trims browser whitespace at the edges of names and codes without changing their contents", () => {
  const spaces =
    "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
  const fields = { session: "browser", color: "cyan" } as const;
  for (const edge of spaces) {
    const name = edge + "A 🎲 B" + edge;
    expect(setupScreen({ ...fields, name }).create?.hostName).toBe("A 🎲 B");
    expect(setupScreen({ ...fields, name, code: edge + "ab12" + edge }).join).toMatchObject({
      playerName: "A 🎲 B",
      lobbyCode: "AB12",
    });
    expect(setupScreen({ ...fields, name: edge })).toMatchObject({
      disabled: true,
      issue: "empty",
      create: null,
    });
  }
  const name = "\u0085A\u200b";
  expect(setupScreen({ ...fields, name }).create?.hostName).toBe(name);
});

it("only authorizes effects for the current command, once", () => {
  const initial = updateHome(undefined, { kind: "init", session: "one", code: null });
  const submit = {
    kind: "submit",
    revision: initial.revision,
    name: "\u00a0Kit\ufeff",
    color: "cyan",
  } as const;
  const sending = updateHome(initial, submit);
  expect(sending.effects).toMatchObject({ name: "Kit", color: "cyan" });
  const accepted = { kind: "finish", revision: sending.revision, matchId: "first" } as const;
  const finished = updateHome(sending, accepted);
  expect(finished.effects.navigate).toBe("first");
  expect(updateHome(finished, accepted).effects).toEqual(initial.effects);
  const changed = updateHome(sending, { kind: "context", session: "two", code: null });
  expect(updateHome(changed, submit)).toEqual(changed);
  const current = updateHome(changed, { ...submit, revision: changed.revision });
  expect(current.ready).toMatchObject({ create: { body: { sessionId: "two" } } });
  for (const stale of [
    accepted,
    {
      kind: "finish",
      revision: sending.revision,
      failure: appError({ _tag: "PlayerColorAlreadyTaken", colorId: "cyan" }),
    } as const,
  ]) {
    expect(updateHome(current, stale)).toEqual({ ...current, effects: initial.effects });
  }
});

it("keeps an editable seat draft through rejection and only clears it on acceptance", () => {
  const start = updateHome(undefined, { kind: "init", session: "browser", code: null });
  const name = "  🙂 Sam  ";
  const draft = updateHome(start, { kind: "edit", name });
  const submit = {
    kind: "submit",
    revision: draft.revision,
    players: [],
    name,
    color: "cyan",
  } as const;
  const joining = updateHome(draft, submit);
  expect(joining.seat).toEqual({ type: "JOIN", playerName: "🙂 Sam", playerColorId: "cyan" });
  expect(updateHome(joining, submit)).toEqual(joining);
  const failure = appError({ _tag: "PlayerColorAlreadyTaken", colorId: "cyan" });
  const rejected = updateHome(joining, { kind: "finish", revision: joining.revision, failure });
  expect(rejected).toMatchObject({
    draft: name,
    seat: null,
    busy: false,
    effects: { failure, color: null },
  });
  const retry = updateHome(rejected, { ...submit, revision: rejected.revision, color: "mint" });
  expect(
    updateHome(retry, { kind: "finish", revision: retry.revision, accepted: true }),
  ).toMatchObject({
    draft: null,
    seat: null,
    busy: false,
    effects: { color: "mint" },
  });
});

it("restores only the same guest's draft at the same table, without reviving a pending join", () => {
  const original = { kind: "table", matchId: "first", session: "guest" } as const;
  const name = "  🙂 Val  ";
  const draft = updateHome(updateHome(undefined, original), { kind: "edit", name });
  const pending = updateHome(draft, {
    kind: "submit",
    name,
    color: "cyan",
    players: [],
    revision: draft.revision,
  });
  expect(pending.seat).toMatchObject({ type: "JOIN", playerName: "🙂 Val" });
  const blocked = updateHome(pending, { kind: "table", matchId: "first" });
  expect(blocked).toMatchObject({ viewer: null, seat: null, busy: false });
  const restored = updateHome(blocked, original);
  expect(restored).toMatchObject({ draft: name, seat: null, busy: false });
  const retry = updateHome(restored, {
    kind: "submit",
    name,
    color: "mint",
    players: [],
    revision: restored.revision,
  });
  expect(retry.seat).toMatchObject({ playerColorId: "mint" });
  expect(updateHome(retry, { kind: "finish", revision: pending.revision, accepted: true })).toEqual(
    retry,
  );
  for (const change of [{ matchId: "second" }, { session: "other" }]) {
    const fresh = updateHome(blocked, { ...original, ...change });
    expect(fresh.draft).toBeNull();
    expect(updateHome(fresh, original).draft).toBeNull();
  }
});

it("submits the visible draft and distinguishes an absent lobby from a failed lookup", () => {
  const initial = updateHome(undefined, { kind: "init", session: "s", code: "C0DE" });
  const edited = updateHome(initial, { kind: "edit", name: "Kit" });
  const pending = updateHome(edited, {
    kind: "submit",
    name: "saved",
    color: "cyan",
    revision: edited.revision,
  });
  expect(pending.pending?.playerName).toBe("Kit");
  const found = { kind: "found", code: "C0DE", revision: pending.revision } as const;
  expect(updateHome(pending, found).effects.toast).toBe("join");
  expect(updateHome(pending, { ...found, missing: true }).effects.failure).toEqual({
    _tag: "LobbyNotFound",
    message: "LOBBY_NOT_FOUND",
  });
});
