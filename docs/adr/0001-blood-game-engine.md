# 1. The game rules are a Blood WebAssembly module

[ADR 3](0003-native-blood.md) supersedes this decision from 2026-12-23 for
[#1332](https://github.com/samaluk/flip-x/issues/1332).

## Decision

Every gameplay rule lives in `game/engine/rules/` and is written in
[Blood](https://github.com/anomalyco/blood): the deck and shuffle, draws, turns, action cards,
scoring, round completion, dealer rotation, the winner, and which commands are allowed. There is no
TypeScript copy.

[Issue #1368](https://github.com/samaluk/flip-x/issues/1368) extends the module to the whole match.
`game/logic/wasm-module.ts` passes JSON to one exported function. The application and browser
bindings decode the results with Effect schemas. The original `executeCommand` and `scoreHands`
bindings remain for rule tests and fixtures. [ADR 2](0002-durable-object-matches.md) covers storage
and delivery.

The module is deterministic and imports nothing from the host. A shuffled deck needs a 64-bit seed,
which the host draws from Effect's `Random`.

## Browser views

The browser runs the same module as the Worker. It can build the home page before opening a socket,
then render a viewer's match from a snapshot. Blood builds keyed element trees and names the actions.
The React adapter applies those trees through a fixed set of elements, design-system components and
event bindings. This keeps focus, keyboard input, localization and animation on their existing platform
implementations. The [original layout](https://github.com/samaluk/flip-x/blob/35b9aee79fe731517fb1b6ce449f956d45ea92f2/docs/repo-layout.md)
describes the boundary.

## Player names

The engine trims submitted names and lobby codes with ECMAScript whitespace rules. A name
occupies 1–20 UTF-16 code units. A Join compares the trimmed candidate with the stored spelling
of every other player's name using locale-independent lowercase. Existing names keep their
spelling, including any padding in imported records. The engine never persists comparison keys.

Node 26.15.1 uses Unicode 17. Blood 0.0.23 provides simple case mappings from Unicode 18.
Comparing all scalars found 20 extra lowercase mappings in Blood. Restricting conversion to
Unicode 17's Cased property excludes those additions. Lowercase İ expands to i plus U+0307.
For final Σ the engine skips Case_Ignorable characters on either side before testing for a
preceding cased letter and no following cased letter (Unicode §3.13).

Run `node scripts/name-casing.mts` with the pinned Node version to regenerate `casing_data.blood`.
The two properties use sorted start and end boundaries of half-open ranges. Avatars select
whole grapheme clusters before uppercasing. The other two arrays pair scalars with uppercase
expansions such as ß → SS. Blood handles single-scalar mappings whose uppercase result is
cased in Unicode 17. Recheck these comparisons when changing either runtime.

## The committed artifact

`game/engine/_generated/wasm.ts` holds the module as base64, so Vercel and `pnpm install`
need no Blood toolchain. Vitest and browser tests decode it. The Worker's build writes it to a file,
because workerd only runs WebAssembly that was compiled when it was deployed.

- `pnpm exec vp run engine:build` rebuilds it, `pnpm exec vp run engine:test` checks the rules.
- `game/engine/toolchain/mise.lock` pins Blood and wasi-sdk 35 (`clang` and `wasm-ld`) by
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
`shuffles.json` still holds card orders recorded from TypeScript. `baseline.json` was recorded again
from the Blood engine after the rule fixes below. Regenerate it only for an intended rule change.

`rules_tests.blood` checks rules that were written separately from the engine. It explores every line
of play over all 7,776 five-card decks for three players, proves that each round ends if players keep
choosing to stay, and plays random matches that must keep one deck across rounds.

Measured on an Apple Silicon laptop:

| | TypeScript | Blood |
| --- | ---: | ---: |
| Module, raw / gzip | | 293,219 / 95,151 bytes |
| Decode and instantiate | | 0.5 ms |
| One hit, four players (Node, p50) | 0.002 ms | 0.09 ms |
| Turn mutation (local Convex, p50) | 35 ms | 40 ms |
| Snapshot query (local Convex, p50) | 26 ms | 30 ms |

## Rule fixes made after the port

The TypeScript rules broke `docs/game-rules.md`, and the port first kept that behaviour. These are now
fixed:

1. The opening deal always reaches every waiting player. Freezing yourself with the first card used to
   end the round, and an opening Flip Three used to leave later players without a turn.
2. Every action card set aside during a Flip Three resolves, in draw order, even across nested Flip
   Threes. The second one used to be stranded when the first needed a target choice. Rounds store the
   order in the optional `setAsideCardIds`.
3. `START_NEXT_ROUND` is rejected with `INVALID_MATCH_STATE` while a round is in play.
4. The draw pile carries over between rounds, and the discard pile is reshuffled when it runs out. If
   both are empty a hit fails with `DECK_EXHAUSTED`. A Flip Three then ends early and the opening deal
   lets the remaining players in without a card, so a round can always finish.

After a tie at the target everyone keeps playing. That was always the behaviour, and the rules now
say so.

In 600 seeded matches replayed on both versions, every first difference came from one of these four
fixes. Stored rounds need no migration. A round that stopped mid-deal finishes its deal, and a
stranded card resolves, on the next turn.

The engine works in whole numbers. Stacked decks sent to the API must now have at least one card,
unique card ids and whole card values from 0 to 1000. The app never sends one, so stored cards with other values are not supported.

## Consequences

Blood is pre-alpha and breaks compatibility between versions, so an upgrade is a deliberate change:
update the lockfile, rebuild, and run both test suites.
