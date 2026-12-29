import * as Schema from "effect/Schema";
import { expect, it } from "vite-plus/test";

import { MatchState } from "@/game/logic/match-state";
import { callEngine } from "@/game/logic/wasm-module";

const decodeChange = Schema.decodeUnknownSync(
  Schema.Struct({ changed: Schema.Struct({ state: MatchState }) }),
);

function create(hostName: string) {
  return callEngine({
    create: { input: { matchId: "m", lobbyCode: "ABCD", sessionId: "host", hostName } },
  });
}

it("validates the trimmed host name in UTF-16 units in the compiled engine", () => {
  const edge = " \u00a0\ufeff";
  const limit = "🙂".repeat(10);
  for (const invalid of [edge, limit + "a"]) {
    expect(create(invalid)).toMatchObject({
      failure: { error: { _tag: "InvalidHostName", name: invalid.trim() } },
    });
  }
  for (const name of [limit, "\u0085", "x".repeat(20)]) {
    const { changed } = decodeChange(create(edge + name + edge));
    expect(changed.state.players[0]?.displayName).toBe(name);
  }
});

function join(state: MatchState, playerName: string, session = "guest", extra = {}) {
  return callEngine({
    perform: {
      state,
      session,
      request: { type: "JOIN", playerName },
      seed: { high: 0, low: 1 },
      ...extra,
    },
  });
}

it("compares the stored display string with the trimmed candidate without accepting caller keys", () => {
  const state = decodeChange(create("Amber")).changed.state;
  const rejection = { failure: { error: { _tag: "NameAlreadyTaken", name: "AMBER" } } };
  expect(join(state, "  AMBER\ufeff", "other", { keys: ["fake", "different"] })).toMatchObject(
    rejection,
  );
  expect(join(state, "AMBER")).toMatchObject(rejection);
  expect(join(state, " \u00a0")).toMatchObject({
    failure: { error: { _tag: "InvalidPlayerName", name: "" } },
  });
  const { changed } = decodeChange(join(state, "  AmBer  ", "host"));
  expect(changed.state.players).toEqual([{ ...state.players[0], displayName: "AmBer" }]);
  const legacy = {
    ...state,
    players: state.players.map((p) => ({ ...p, displayName: " Amber " })),
  };
  expect(
    decodeChange(join(legacy, " Amber ")).changed.state.players.map((p) => p.displayName),
  ).toEqual([" Amber ", "Amber"]);
});

it("compares names like the deployed locale-independent lowercase operation", () => {
  for (const name of [
    "İ",
    "İzmir",
    "ΟΣ",
    "Σ",
    "ΣΣ",
    "A’Σ",
    "AΣ.Β",
    "AΣ\u0301B",
    "A\u0345Σ",
    "AΣ\u0345",
    "𐐀Σ",
    "\ua7dd",
    "\u{1df40}Σ",
    "ẞ",
    "K",
  ]) {
    const state = decodeChange(create(name)).changed.state;
    const lower = name.toLowerCase();
    expect(join(state, lower), name).toMatchObject({
      failure: { error: { _tag: "NameAlreadyTaken", name: lower } },
    });
  }
  const pairs: [string, string][] = [
    ["İ", "i"],
    ["ΟΣ", "οσ"],
    ["AΣ’Z", "aς’z"],
    ["ß", "ss"],
    ["é", "e\u0301"],
    ["\ua7dd", "\u0277"],
  ];
  for (const [name, distinct] of pairs) {
    const state = decodeChange(create(name)).changed.state;
    expect(decodeChange(join(state, distinct)).changed.state.players[1]?.displayName).toBe(
      distinct,
    );
  }
});

it("trims lobby codes before uppercasing only ASCII", () => {
  expect(callEngine({ validate: { code: "\ufeff a0b1\u00a0" } })).toEqual({
    valid: { code: true, normalized: "A0B1" },
  });
  for (const code of ["\u0085a0b1", "ſABC", "ab c", "ı123"]) {
    expect(callEngine({ validate: { code } })).toMatchObject({ valid: { code: false } });
  }
});
