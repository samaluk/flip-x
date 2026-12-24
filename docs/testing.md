# Testing

Testing style and test-construction guidance: [`testing-principles.md`](testing-principles.md).

The repo is optimized for fast local PR signal first. Pure engine, infrastructure, contract, UI, and Confect-backed tests are the default confidence layer. Backend smoke, VRT, and E2E suites are narrower and should only cover runtime wiring or user-visible regressions.

## Fast Local Default

`pnpm exec vp run test` runs:

- `pnpm exec vp run test:engine`
- `pnpm exec vp run test:infra`
- `pnpm exec vp run test:contract`
- `pnpm exec vp run test:ui`
- `pnpm exec vp run test:confect`

These suites do not require a running Convex backend.

## Suite Map

### Engine Unit

- Command: `pnpm exec vp run test:engine`
- Tool: Vitest with `node`
- Paths: `tests/unit/engine/**`
- Owns: the compiled engine module: scoring, turn resolution, Flip Three, deck construction and shuffling, round completion, seeded match recordings, and deterministic replay diagnostics.
- Delete duplicate coverage when the assertion needs Convex, React, or persistence to be meaningful.

### Engine Rules (Blood)

- Command: `pnpm exec vp run engine:test`
- Tool: `blood check` and `blood test` with the pinned toolchain. Needs mise and Clang 16+.
- Paths: `game/engine/rules/*_tests.blood`
- Owns: exhaustive and random-play invariants. Not part of `pnpm exec vp run test`.

### Infrastructure Unit

- Command: `pnpm exec vp run test:infra`
- Tool: Vitest with `node`
- Paths: `tests/unit/infrastructure/**`
- Owns: serialization, persisted event mapping, round history projection, and other persistence-boundary helpers without a live database.
- Delete duplicate coverage when it is only rechecking game rules already covered by engine tests.

### Contract

- Command: `pnpm exec vp run test:contract`
- Tool: Vitest with `node`
- Paths: `tests/contract/**`
- Owns: stable public shapes such as `MatchSnapshot`, round history entries, deterministic replay fixtures, and replay DSL invariants.
- Delete duplicate coverage when it asserts component copy, layout, or detailed rule outcomes.

### Confect Local Backend

- Command: `pnpm exec vp run test:confect`
- Tool: Vitest with `node` and `convex-test`
- Paths: `tests/confect/**`
- Owns: Confect refs, schema codecs, command runner behavior, idempotency, persistence, finalization, and deterministic backend replay.
- Delete duplicate coverage from smoke tests unless the assertion depends on deployed runtime wiring.

### React UI

- Command: `pnpm exec vp run test:ui`
- Tool: Vitest with `jsdom`
- Paths:
  - `game/**/*.test.tsx`
  - `tests/integration/**/*.test.tsx`
- Owns: component behavior, controls, player lane rendering, score/history rendering, and lobby code copy.
- Delete duplicate coverage when it tests game rules instead of rendered behavior.

### Shared-table interleavings (Tear)

- Commands: see [Exploring interleavings](#exploring-interleavings-with-tear). Needs [Bun](https://bun.sh) on `PATH`.
- Tool: [Tear](https://github.com/anomalyco/tear), pinned in `devDependencies`
- Paths: `tests/tear/**`. Minimized traces run in Vitest from `tests/integration/shared-table.test.tsx`.
- Owns: the order of clicks, deliveries, renders, disconnects and repeated commands across players at one table.
- Delete duplicate coverage when it checks a game rule. Those belong to the Blood suites.

### Convex Backend Smoke

- Command: `pnpm exec vp run test:backend`
- Tool: Vitest with `node` against a real Convex deployment URL (`NEXT_PUBLIC_CONVEX_URL`)
- Paths: `tests/backend/**`
- Owns: deployed Convex wrapper registration, presence component integration, create/join/start smoke, one valid turn, and one invalid actor rejection.
- Delete duplicate coverage when it replays deterministic scenarios or exhaustively checks game rules.

This suite is destructive for its target deployment. The wrapper clears all app data before the suite starts, and backend tests clear data between tests.

### Visual Regression

- Command: `pnpm exec vp run test:vrt`
- Update baselines: `pnpm exec vp run test:vrt:update`
- Tool: Vitest browser with Playwright provider, executed in Linux Docker
- Paths: `game/**/*.vitest.tsx`
- Owns: high-value visual states only. Prefer representative states over exhaustive card matrices unless visual styling genuinely varies by every value.
- Delete duplicate baselines when the corresponding VRT file is removed or moved.

### End-to-End

- Command: `pnpm exec vp run test:e2e`
- Tool: Playwright against the running app and the same Convex deployment URL as backend smoke
- Paths: `e2e/**`
- Owns: critical browser journeys (create/join/start/hit, join-by-code seat claim) and instant-navigation shell regressions (`e2e/instant-navigation.spec.ts`, #487).
- Delete duplicate coverage when it tests game rules better covered by engine or Confect tests.

CI and deployment-backed E2E runs launch Next.js directly with Node so Playwright
can stop the entire server process group. Do not wrap that `webServer.command`
in `pnpm run` or `pnpm exec`: pnpm 12.6.0 isolates the child process group,
leaving Next.js alive and Playwright waiting on its output pipes during teardown
([pnpm#15555](https://github.com/pnpm/pnpm/issues/15555)). CI prints individual
test results as well as GitHub annotations, and bounds the E2E step to 15 minutes.

## Backend and E2E: local vs preview

[`scripts/convex-preview-test.sh`](scripts/convex-preview-test.sh) prepares the deployment and runs your command (Vite+ or Playwright).

**Default on developer machines** (no `CI`, no `GITHUB_ACTIONS`): **local Convex backend**

1. One-time setup: select a local deployment, e.g. `npx convex deployment create local --select` (see [Convex local deployments](https://docs.convex.dev/cli/local-deployments)).
2. Each run: `convex dev --once --start` syncs functions, then keeps the local backend running while the wrapper reads `NEXT_PUBLIC_CONVEX_URL`, clears app data, and runs the suite. Stop any existing Convex dev process for that deployment first.
3. No `CONVEX_DEPLOY_KEY` required for this path.

**CI and opt-in preview** (`CI=true`, `GITHUB_ACTIONS` set, or `CONVEX_TEST_USE_PREVIEW=1` locally): **cloud preview deployment**

- Runs `convex deploy --preview-name …`; uses [`scripts/write-convex-url.mjs`](scripts/write-convex-url.mjs) to capture the deployment URL.
- Requires a preview-capable `CONVEX_DEPLOY_KEY` in the environment or `.env.local` (the Convex CLI loads `.env.local` from the project directory).
- Requires `POSTHOG_PROJECT_TOKEN` on the preview deployment (`@posthog/convex` v2). New previews inherit [project defaults](https://docs.convex.dev/production/environment-variables#project-environment-variable-defaults) for the preview type (placeholder token unless you set GitHub secret `POSTHOG_PROJECT_TOKEN`). In GitHub Actions, the script deletes and recreates the PR preview each run so defaults apply; locally it only patches an existing preview.

Preview naming:

- Local machines using preview mode: `local-<user>-<git-branch>` (or override with `PREVIEW_DEPLOYMENT_NAME`)
- PR CI: `pr-<number>`
- Push CI: branch name via `PREVIEW_DEPLOYMENT_NAME`

Escape hatch: set `CONVEX_TEST_USE_PREVIEW=1` when you need to reproduce CI-style preview behavior locally.

### PR preview cleanup

[`.github/workflows/cleanup-convex-preview.yml`](../.github/workflows/cleanup-convex-preview.yml) deletes the cloud preview deployment when a pull request is closed or merged. It calls [`scripts/delete-convex-preview.mjs`](../scripts/delete-convex-preview.mjs) with the same preview name CI uses (`pr-<number>`).

One-time setup for the workflow:

1. In the [Convex dashboard](https://dashboard.convex.dev), create a **team access token** for the team that owns this project.
2. Add it to GitHub as repository secret `CONVEX_TEAM_ACCESS_TOKEN`.
3. Add your Convex team slug as repository variable `CONVEX_TEAM_SLUG` (the segment after `/t/` in the dashboard URL).

Manual cleanup (same preview name as CI):

```bash
export CONVEX_TEAM_ACCESS_TOKEN='…'
export CONVEX_TEAM_SLUG='your-team-slug'
PREVIEW_DEPLOYMENT_NAME=pr-123 node scripts/delete-convex-preview.mjs
```

Convex also expires unused preview deployments automatically (5 days on Free/Starter, 14 days on higher plans). The workflow removes them immediately when the PR ends.

## Exploring interleavings with Tear

`tests/tear` seats two or three players in one process. Each has the real game page, React and Convex
client. They share the real Confect functions on `convex-test`. Only the network between them is a
stand-in, `tests/tear/sync-backend.ts`, which speaks the Convex sync protocol and holds every message
until the test delivers it. React's rendering is held the same way.

```bash
pnpm exec vp test run --project ui tests/integration/shared-table.test.tsx   # minimized traces, about 3 s
pnpm exec vp run test:tear                                                   # 25 fixed-seed trials per test, about 30 s
pnpm exec vp run test:tear:explore --seed 42                                 # 10 minutes; change the seed each run
```

A failure prints its shortest steps and a `replay:` command. Run it with `pnpm exec`, and add `--twice`
to compare two replays or `--record <dir>` to step through one with `tear view <dir>`. Then add the
steps to `shared-table.test.tsx`, because a token stops working once the offered choices change.

`test:tear:at` runs today's model against the app at another commit, in a throwaway export. These
rediscover the failures fixed in #1339, and the ones found after it:

```bash
pnpm exec vp run test:tear:at d826bd1^ --test interleaved-table --runs 100   # clicked twice before the reply
pnpm exec vp run test:tear:at d826bd1^ --test settled-table --runs 100       # same target twice, stale version
pnpm exec vp run test:tear:at 40b621f --keep-going --runs 100                # everything found after #1339
```

What Tear decides, and so replays exactly: clicks, when each message reaches the server or a player,
dropped connections, repeated commands, renders, the clock and random values.

What it doesn't decide:

- **Convex itself.** Mutations run one at a time, so conflicts, retries, query invalidation and
  scheduling inside a real deployment aren't explored. Request deduplication and message order within
  one connection are modeled on the client's protocol, not observed.
- **The browser.** Pages run in jsdom. Players share one copy of React, so one `paint` renders all of them.
- **Time.** The clock doesn't advance, so heartbeats, inactivity timeouts and the five-minute
  idempotency window never expire.

`e2e/shared-table.spec.ts` covers part of that gap. It holds and loses replies between two real browsers
and a local Convex backend, but the backend's own timing isn't controlled, so it can't be replayed.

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
doubles carry `TODO(landmines)` suppressions in their files; the six existing
timeout settings (one test, three in the main Vitest config, and two in the
backend config) are exact per-file counts that must decrease when fixed.

Backend / E2E on your machine (default: **local** Convex — fast, no preview deploy key):

```bash
pnpm exec vp run test:backend
pnpm exec vp run test:e2e
```

Force **cloud preview** locally (matches CI behavior; requires `CONVEX_DEPLOY_KEY` in the environment or `.env.local`):

```bash
CONVEX_TEST_USE_PREVIEW=1 pnpm exec vp run test:backend
CONVEX_TEST_USE_PREVIEW=1 pnpm exec vp run test:e2e
```

Full local validation including smoke suites:

```bash
pnpm exec vp run test
pnpm exec vp run test:vrt
pnpm exec vp run test:backend
pnpm exec vp run test:e2e
```

## Deterministic Tests

Deterministic tests replay a recorded game using the exact same player decisions and deck order. They verify that the game produces the same outcome from the same input without relying on randomness.

Fixtures and runners live in `tests/fixtures/deterministic/`. Local engine and Confect suites own deterministic behavior. Smoke tests should only keep deterministic setup coverage if it is needed to prove deployed wrapper/runtime wiring.
