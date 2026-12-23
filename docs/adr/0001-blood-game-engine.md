# 1. The game rules are a Blood WebAssembly module

Status: accepted, 2026-12-23. Tracks [#1332](https://github.com/samaluk/flip-x/issues/1332).

## Decision

Every gameplay rule lives in `game/engine/rules/` and is written in
[Blood](https://github.com/anomalyco/blood): the deck and shuffle, draws, turns, action cards,
scoring, round completion, dealer rotation, the winner, and which commands are allowed. There is no
TypeScript copy.

`game/engine/engine.ts` is the only way in. `executeCommand` takes a position and a command and
answers the next position with its events and scores, or a typed rejection. `scoreHands` scores the
hands in a snapshot. Both send one JSON request to one exported function and decode the answer with
an Effect schema. Convex still owns loading, persistence, sessions, versions and idempotency.

The module is deterministic and imports nothing from the host. A shuffled deck needs a 64-bit seed,
which the host draws from Effect's `Random`.

## The committed artifact

`game/engine/_generated/wasm.ts` holds the module as base64, so Convex, Vercel and `pnpm install`
need no Blood toolchain. Convex, `convex-test`, Vitest and browser tests all load it the same way.
Convex can import `.wasm` files itself, but the test runners can't.

- `pnpm exec vp run engine:build` rebuilds it, `pnpm exec vp run engine:test` checks the rules.
- `game/engine/toolchain/mise.lock` pins Blood 0.0.19 and wasi-sdk 35 (`clang` and `wasm-ld`) by
  checksum. They install under the user's cache directory, outside the global mise setup, because a
  global wasi-sdk puts its own `clang` on `PATH`.
- The file records a hash of the sources, the lockfile and the build script. A test fails when they
  no longer match.
- Rebuilding on one platform gives identical bytes. macOS and Linux differ slightly, because Blood
  links host-specific builds of its standard library. CI therefore rebuilds on Linux and replays the
  tests instead of comparing bytes.

A trap discards the instance, and the next call starts a fresh one.

## Evidence

`tests/fixtures/seeded-matches/` plays seeded matches through `runGameCommandProgram` and
`saveCommandResult` over an in-memory database and digests every table after each command. Before the
TypeScript rules were removed, the same harness ran at `c03ccfb` and on the Blood engine. All 10,600
matches agreed on every rejection, event and stored row, and 600 shuffles agreed on card order.
`baseline.json` and `shuffles.json` are recordings of the **TypeScript** engine. Regenerate them only
for an intended rule change.

`rules_tests.blood` checks rules that were written separately from the engine. It explores every line
of play over all 7,776 five-card decks for three players, proves that each round ends, and plays
random full-deck games.

Measured on an Apple Silicon laptop:

| | TypeScript | Blood |
| --- | ---: | ---: |
| Module, raw / gzip | | 290,642 / 93,707 bytes |
| Decode and instantiate | | 0.5 ms |
| One hit, four players (Node, p50) | 0.002 ms | 0.09 ms |
| Turn mutation (local Convex, p50) | 35 ms | 40 ms |
| Snapshot query (local Convex, p50) | 26 ms | 30 ms |

## Inherited behaviour that breaks `docs/game-rules.md`

The port kept these as they were. Each needs its own decision and a new baseline.

1. A player who freezes themselves with the first card of the opening deal ends the round, because
   nobody is active yet. The other players get no cards.
2. When a Flip Three sets aside two action cards and the first one needs a target choice, the second
   stays in the player's hand and never resolves.
3. `START_NEXT_ROUND` is accepted while a round is still in play.
4. Every round gets a fresh deck, and an empty draw pile ends the round. The rules say to carry the
   deck over and reshuffle the discard pile.
5. After a tie at the target, everyone plays on, not only the tied players.

## Consequences

Blood is pre-alpha and breaks compatibility between versions, so an upgrade is a deliberate change:
update the lockfile, rebuild, and run both test suites.
