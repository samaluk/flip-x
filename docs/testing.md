# Testing

Testing style and test-construction guidance: [`testing-principles.md`](testing-principles.md).

The repo is optimized for fast local PR signal first. Pure engine, infrastructure, contract, UI, and match tests are the default confidence layer. The Worker, trace, VRT, and E2E suites are narrower and should only cover runtime wiring or user-visible regressions.

## Fast Local Default

`pnpm exec vp run test` runs:

- `pnpm exec vp run test:engine`
- `pnpm exec vp run test:infra`
- `pnpm exec vp run test:contract`
- `pnpm exec vp run test:ui`
- `pnpm exec vp run test:match`

These suites start no server.

The files of a project share one process and jsdom window per worker (`isolate: false`), because building
them again for every file took most of the run. `tests/fresh-modules.ts` drops the loaded modules before
each file, so our modules and mocks never reach the next one. Packages stay loaded. `tests/setup.ts`
repeats what Testing Library sets up only once per process: unmounting and React's `act` warnings.

Undo changes to globals, `process.env` and `document` in the file that makes them. To look for a leak
between files, shuffle them: `pnpm exec vp run test --sequence.shuffle.files --sequence.seed=1`.

## Suite Map

### Engine Unit

- Command: `pnpm exec vp run test:engine`
- Tool: Vitest with `node`
- Paths: `tests/unit/engine/**`
- Owns: the compiled engine module: scoring, turn resolution, Flip Three, deck construction and shuffling, round completion, seeded match recordings, and deterministic replay diagnostics.
- Delete duplicate coverage when the assertion needs React or a server to be meaningful.

### Engine Rules (Blood)

- Command: `pnpm exec vp run engine:test`
- Tool: `blood check` and `blood test` with the pinned toolchain. Needs mise and Clang 16+.
- Paths: `game/engine/rules/*_tests.blood`
- Owns: exhaustive and random-play invariants. Not part of `pnpm exec vp run test`.

### Infrastructure Unit

- Command: `pnpm exec vp run test:infra`
- Tool: Vitest with `node`
- Paths: `tests/unit/infrastructure/**`
- Owns: event decoding, error messages, and other small shared helpers.
- Delete duplicate coverage when it is only rechecking game rules already covered by engine tests.

### Contract

- Command: `pnpm exec vp run test:contract`
- Tool: Vitest with `node`
- Paths: `tests/contract/**`
- Owns: stable public shapes such as `MatchSnapshot`, round history entries, deterministic replay fixtures, and replay DSL invariants.
- Delete duplicate coverage when it asserts component copy, layout, or detailed rule outcomes.

### Match

- Command: `pnpm exec vp run test:match`
- Tool: Vitest with `node`
- Paths: `tests/unit/match/**`
- Owns: who may do what to a match and when: joining, settings, versions, turns, scores, what each player may see, deterministic replays, analytics events, and round history. `tests/builders/match-table.ts` drives a match by player name.
- Delete duplicate coverage when it checks a game rule, or needs a socket or storage to be meaningful.

### Match Worker

- Command: `pnpm exec vp run test:worker`
- Tool: Vitest with `node`. Miniflare runs the bundle Wrangler builds on workerd.
- Paths: `tests/worker/**`
- Owns: HTTP and socket handling, simultaneous requests, repeated requests, lobby codes, session limits, the import endpoint, and what a production configuration refuses.
- Delete duplicate coverage when a match test can prove it without a server.

### React UI

- Command: `pnpm exec vp run test:ui`
- Tool: Vitest with `jsdom`
- Paths:
  - `game/**/*.test.tsx`
  - `tests/integration/**/*.test.tsx`
- Owns: component behavior, controls, player lane rendering, score/history rendering, and lobby code copy.
- Delete duplicate coverage when it tests game rules instead of rendered behavior.

### Multiplayer interleavings (Tear)

- Commands: `pnpm exec vp run test:traces` and `pnpm exec vp run test:tear`. See [Exploring interleavings](#exploring-interleavings-with-tear). Both need [Bun](https://bun.sh), which `mise install` provides.
- Tool: [Tear](https://github.com/anomalyco/tear), pinned in `devDependencies`
- Paths: `tests/tear/**` explores, `tests/traces/**` replays what was found on Tear and on workerd.
- Owns: the order of clicks, frames, renders, disconnects, timers, hibernation and restarts between players of one match.
- Delete duplicate coverage when it checks a game rule. Those belong to the Blood suites.

### Visual Regression

- Command: `pnpm exec vp run test:vrt`
- Update baselines: `pnpm exec vp run test:vrt:update`
- Tool: Vitest browser with Playwright provider, executed in Linux Docker
- Paths: `game/**/*.vitest.tsx`
- Owns: high-value visual states only. Prefer representative states over exhaustive card matrices unless visual styling genuinely varies by every value.
- Delete duplicate baselines when the corresponding VRT file is removed or moved.

### End-to-End

- Command: `pnpm exec vp run test:e2e`
- Tool: Playwright against the app and a Worker that it starts with empty storage. Needs no account.
- Paths: `e2e/**`
- Owns: critical browser journeys (create/join/start/hit, join-by-code seat claim) and instant-navigation shell regressions (`e2e/instant-navigation.spec.ts`, #487).
- Delete duplicate coverage when it tests game rules better covered by engine or match tests.

E2E runs launch Next.js directly with Node so Playwright
can stop the entire server process group. Do not wrap that `webServer.command`
in `pnpm run` or `pnpm exec`: pnpm 12.6.0 isolates the child process group,
leaving Next.js alive and Playwright waiting on its output pipes during teardown
([pnpm#15555](https://github.com/pnpm/pnpm/issues/15555)). CI prints individual
test results as well as GitHub annotations, and bounds the E2E step to 15 minutes.

## Exploring interleavings with Tear

`tests/tear` seats two or three players. Each is a process of its own with the real game page, React and
socket client. They play on the Worker we ship, in Tear's emulation of Cloudflare. Tear decides every
click, render, frame, disconnect, timer and restart, and every choice between waiting requests.

```bash
pnpm exec vp run test:traces                       # 12 recorded traces on Tear and workerd, about 25 s
pnpm exec vp run test:tear                         # 25 trials of each system, about 80 s
pnpm exec vp run test:tear:explore --seed 42       # 10 minutes; change the seed each run
```

| System | Explores |
| --- | --- |
| `table.system.ts` | Two players in a round, with every fault |
| `lobby.system.ts` | Settings and the start, with every fault |
| `rounds.system.ts` | Three players on a good network, which gets further into a match |

`invariants.ts` checks after every step that accepted commands advance the match exactly once, retries
repeat their reply, players see only their own view, screens never go back, silent players go offline,
and everyone agrees once the network settles. The last steps of a trial only repair the network, so
every trial must end in agreement.

A failure prints its shortest steps and a `replay:` command. Run it with `TEAR_DET=0 pnpm exec`, and add
`--twice` to compare two replays or `--record <dir>` to step through one with `tear view <dir>`. Then add
the steps to `tests/traces/match-traces.ts`, because a token stops working once the offered choices
change. A trace also has to pass on workerd.

`planted-worker.ts` holds a race that Tear must find:

```bash
TEAR_DET=0 pnpm exec tear test tests/tear/table.system.ts --conditions development \
  --schedule random --plant-bug
```

What Tear can't tell us:

- **The runtime.** The Worker runs on Bun, not workerd. Tear accepts things workerd refuses, such as
  compiling WebAssembly at run time. The Worker and trace suites run on workerd for that reason.
- **Cloudflare.** Placement, cold starts and the network between a phone and a room aren't modeled.
- **The browser.** Pages run in jsdom. A snapshot renders as soon as it arrives, so `paint` only
  decides when transitions and effects run.

Workarounds, with details in `.agents/friction-log/`:

- `env.evict` also cuts the room's sockets without telling anyone. The systems use it as a connection
  that dies silently. Hibernation is `{ worker: { kind: "reset-isolate", isolate: "MatchRoom" } }`.
- `scripts/tear.sh` sets `TEAR_DET=0`, which makes trials about six times faster.
- `openSystem` from `@anomaly/tear/dst` gives the room the real clock. Traces run through `tear test`.

## Typical Commands

Fast local validation:

```bash
pnpm exec vp run check
pnpm exec vp run test
pnpm exec vp run build
```

`pnpm exec vp run check` includes a separate `lint:landmines` pass. The core lint pass ignores
test files; the Landmines pass uses `.oxlintrc.landmines.json` with only the five
testing rules and scans those files without the core ignore list. Existing test
doubles carry `TODO(landmines)` suppressions in their files; the four existing
timeout settings (one test, one in the Playwright config, and two in the main
Vitest config) are exact per-file counts that must decrease when fixed.

With servers, all local and disposable:

```bash
pnpm exec vp run test:worker
pnpm exec vp run test:traces
pnpm exec vp run test:tear
pnpm exec vp run test:vrt
pnpm exec vp run test:e2e
```

## Deterministic Tests

Deterministic tests replay a recorded game using the exact same player decisions and deck order. They verify that the game produces the same outcome from the same input without relying on randomness.

Fixtures and runners live in `tests/fixtures/deterministic/`. The engine and match suites own deterministic behavior.
