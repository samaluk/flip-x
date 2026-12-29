# AGENTS.md

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project Overview

Flip-x is a shared-table web app for playing the press-your-luck card game with
live turn tracking, action-card resolution, and automatic scoring to 200 points.

- Runtime stack: TypeScript 7 (Next `experimental.useTypeScriptCli`),
  Next.js, React, Cloudflare Workers and Durable Objects, Effect.
- UI stack: Tailwind CSS 4, shadcn/ui on UI SDK, Lucide icons, Motion.
- Testing stack: Vite+ (Vitest), Playwright, Tear, Miniflare.
- Package manager: pnpm. Node and pnpm versions are pinned in `package.json`.

Architecture references:

- `docs/repo-layout.md` describes the repository layout.
- One Durable Object owns each match. See `docs/adr/0002-durable-object-matches.md`.
- `game/application/` binds the match Worker to Blood. `worker/` handles storage and sockets.
  `game/protocol/` holds the messages.
- Match rules, delivery and browser views are Blood code in `game/engine/rules/`. See
  `docs/adr/0001-blood-game-engine.md`.
- `game/logic/` holds shared types, event codecs and the WebAssembly bridge.
- `game/client/` connects Blood to browser sockets, HTTP and timers.
- `game/ui/view.tsx` maps Blood element trees to React. Edit game views in `game/engine/rules/`.
  For translated view text, edit `game/ui/messages.json` and run `pnpm exec vp run i18n:generate`.

## Required Reading

- For UI changes, read `DESIGN.md` before editing. Use only its colors,
  typography, spacing, radii, and component patterns unless the user explicitly
  asks to deviate. Follow its `## Do's and Don'ts` section.
- For Worker changes, read `docs/adr/0002-durable-object-matches.md`. Never await anything but
  storage between loading a match and saving it.
- For Next.js changes, read the relevant docs under `node_modules/next/dist/docs/`
  before editing.
- For Instant Navigation validation, read `docs/nextjs/instant-navigation-devtools.md`
  and track flag breakages in `docs/nextjs/cache-components-migration.md`.

If `DESIGN.md` changes, run `pnpm exec vp run design:lint` before finishing.

## Development Workflow

Install dependencies:

```bash
pnpm install
```

If the portless proxy is down, run `pnpm exec vp run dev:proxy` in a terminal. Then start both
development daemons.

```bash
pitchfork start --local
```

Pitchfork starts the match Worker on `http://localhost:8787`, then Next.js through portless. The app runs at
`https://flip-x.localhost`. In git worktrees, portless prepends the branch name,
for example `https://<branch>.flip-x.localhost`.

Useful development commands:

- `pitchfork logs worker next`: read the development logs.
- `pitchfork stop --local`: stop both development daemons.
- `pnpm exec vp run dev:worker`: run the match Worker on workerd. It needs no Cloudflare account.
- `pnpm exec vp run dev:app`: run `next dev` directly.
- `PORTLESS=0 pnpm exec vp run dev`: bypass portless and use direct localhost serving.

## Quality Checks

- `pnpm exec vp run check`: run formatting, type-aware core lint and TypeScript diagnostics
  through `vp check`, check the Worker's types, then run the Tailwind and Landmines passes. Core checks use
  [tsconfig.json](tsconfig.json), which excludes tests and `*.test.*` files.
  After UI changes, fix `@shadcn/lint` errors. `shared/ui/` may restyle itself.
  Callers must use variants and theme tokens instead of restyling primitives.
- `pnpm exec vp check --no-fmt --no-lint`: run just the TypeScript diagnostics.
- `pnpm exec vp lint --fix` and `pnpm exec vp run lint:tailwind --fix`: fix core and Tailwind lint issues.
- `pnpm exec vp fmt --check .` and `pnpm exec vp fmt .`: check or write formatting.

- `pnpm exec vp run i18n:check`: validate locale catalogs and extracted message usage with eloqnt (`docs/i18n-check.md`). Component tests use `useExtracted` inline strings — no PO loading in Vitest.
- `pnpm exec vp run design:lint`: validate `DESIGN.md`.
- `pnpm exec vp run build`: run the Next.js production build. It needs `NEXT_PUBLIC_MATCH_SERVER_URL`.
- `pnpm exec vp run build:worker`: bundle the Worker without deploying it.

Run the narrowest meaningful checks while working, then broaden before handing
off changes that touch shared behavior.

## Testing

Detailed reference: `docs/testing.md`.

- `pnpm exec vp run test`: fast local default; runs Vitest `engine`, `infrastructure`,
  `contract`, `ui`, and `match` projects.
- `pnpm exec vp run test:engine`: tests of the committed engine module.
- `pnpm exec vp run engine:test`: Blood type checks and rule invariants (needs mise and Clang 16+).
- `pnpm exec vp run engine:build`: rebuild the committed module after changing `game/engine/rules/`.
- `pnpm exec vp run test:infra`: infrastructure tests.
- `pnpm exec vp run test:contract`: contract tests.
- `pnpm exec vp run test:ui`: UI tests.
- `pnpm exec vp run test:match`: match tests without a server.
- `pnpm exec vp run test:worker`: the bundled Worker on real workerd.
- `pnpm exec vp run test:traces`: recorded multiplayer interleavings on Tear and on workerd (needs Bun).
- `pnpm exec vp run test:tear`: explore new interleavings (needs Bun). Run it after changing
  `worker/`, `game/client/`, `game/protocol/` or how the page sends commands.
- `pnpm exec vp run test:e2e`: Playwright end-to-end tests.
- `pnpm exec vp run test:vrt`: visual regression tests in Linux Docker.
- `pnpm exec vp run test:vrt:update`: refresh visual regression baselines.

Every suite starts its own servers with empty storage, and none needs an account. Never deploy the
Worker, run `node alchemy.run.mts`, or run `wrangler` without `--dry-run` or `dev` unless the user asks.

## Commit Planning

Before making non-trivial edits, plan the work as a sequence of commits. Each
planned commit must be auto-sustentable: it should build on its own, pass the
relevant checks for the touched area, and leave the repository in a coherent
state without relying on a later commit for correctness.

Use this planning rule to shape the implementation:

- Keep unrelated concerns in separate commits.
- Put required schema, type, and generated-code updates in the same commit as
  the behavior that needs them.
- Include tests with the commit that changes the behavior being tested.
- Avoid temporary broken states, feature stubs, or half-migrations unless they
  are deliberately hidden and safe.
- When a change cannot be split into independently valid commits, keep it as one
  commit and explain why.

## Code Style

- Prefer existing project patterns over new abstractions.
- Keep gameplay rules in `game/engine/rules/`; do not reimplement them in
  TypeScript or mix persistence into them.
- Keep permission checks in `game/engine/rules/room.blood` and the rules it calls. `worker/` holds no game knowledge.
- Decode everything that crosses a boundary with an Effect schema: frames, HTTP bodies, stored values.
- Use Effect where the existing boundary already uses Effect; do not introduce
  Effect into plain gameplay rules without a clear architectural reason.
- Use Lucide icons for UI iconography when a matching icon exists.
- Preserve i18n patterns for user-facing text and run `pnpm exec vp run i18n:check` when
  changing messages or message usage (see `docs/i18n-check.md`).
- Do not commit `.env.local`; it is git-ignored and overrides `.env.development`.

## Build And Deployment

- Production build: `pnpm exec vp run build`.
- Production start after build: `pnpm exec vp run start`.
- **Turbopack filesystem cache (Next 16.3):** `turbopackFileSystemCacheForBuild`
  and `turbopackFileSystemCacheForDev` default to `true`; no `next.config.ts`
  flags are required. Build output is stored under `.next/cache/turbopack` (dev
  uses `.next/dev/cache/turbopack`). Warm builds reuse prior compilation work
  when `.next/cache` is preserved. CI caches `.next/cache` in
  `.github/workflows/ci.yml` with a lockfile + source hash key and a lockfile
  restore key so repeat PR builds get partial hits after source-only changes.
  See `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/turbopackFileSystemCache.md`.
- Required Vercel environment variable: `NEXT_PUBLIC_MATCH_SERVER_URL` (the match Worker's address).
  Production builds fail without it.
- CI deploys the existing Worker with Alchemy on pushes to `master`. See README Deployment
  for Infisical Cloud, GitHub OIDC and token scope. Preserve the Worker name and SQLite binding names
  in `scripts/match-worker.mjs`. Local scripts generate ignored Wrangler config for dev and dry runs.
  Leave the separate Alchemy state Worker and historical Convex rollback resources intact.

### React Compiler Evaluation (#489)

Next.js 16.3's native Rust React Compiler is enabled with `reactCompiler: true`
and `experimental.turbopackRustReactCompiler: true` in `next.config.ts`.
Turbopack remains the only supported bundler for this option, and the project
does not install or configure `babel-plugin-react-compiler`.

Measured locally on 2026-08-18 with Node 24.19.0 after clearing `.next/dev`
for the cold run. Each value is one run; readiness is the first successful
request to `/en` from a local server started with `PORT=4311 pnpm dev:app`.

- Dev server ready: 911 ms cold / 264 ms warm with Rust compiler.
- Dev server ready: 546 ms cold / 326 ms warm baseline.
- `pnpm build` compile phase: 5.4 s with Rust compiler / 4.6 s baseline.

`PORTLESS=0 pnpm dev` also reached Ready successfully; the proxy-bypassed
command was used for direct local verification because the timing harness does
not require the portless proxy.

Decision: keep the experimental flag. It increases the first cold dev start and
the measured production compile phase, but improves warm dev startup and passes
the production build without compiler errors. Re-evaluate when Next.js makes
the option stable or its performance changes materially.

## Troubleshooting

- If hooks report an out-of-date installation, run `pnpm install` before
  retrying. For a non-interactive shell, use `CI=1 pnpm install`.

- If mise refuses `bun` in a copy of the repository, that copy's `mise.toml` isn't trusted.

## Agent skills

Engineering workflow skills from [mattpocock/skills](https://github.com/mattpocock/skills)
are installed project-locally under `.agents/skills/` via the
[skills CLI](https://github.com/vercel-labs/skills) and pinned in
[`skills-lock.json`](skills-lock.json). Prefer `/ask-matt` to route; the
main build path is `/grill-with-docs` → `/to-spec` → `/to-tickets` →
`/implement` (with `/tdd` + `/code-review`). On-ramps include `/triage`,
`/diagnosing-bugs`, and `/wayfinder`. Restore with
`npx skills experimental_install` when needed.

### Issue tracker

Issues and PRDs for this repo live in GitHub Issues, managed with `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the default canonical labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: root `CONTEXT.md` plus `docs/adr/`; read relevant docs when exploring. See `docs/agents/domain.md`.

### Agent learning loop

- Before substantial work, run `pnpx frog list`. When tooling, docs, APIs, tests, or conventions cost you time, run `pnpx frog log` before finishing the turn and commit the entry with the work that exposed it.
- Frog's project-local `frog-*` skills live under `.agents/skills/` and are committed here; restore or upgrade them with `pnpx frog@1.0.15 skills add --no-global` only when needed. Keep Frog out of `package.json`. Incur has no skip-symlinks flag, so that command may also create agent-tool dirs such as `.claude/skills`; do not commit them.
- Keep only verified durable discoveries in temporary [`LESSONS.md`](LESSONS.md), then promote them with [the shared learning-loop skill](.agents/skills/lessons-to-config/SKILL.md) and remove them from the inbox. See [`docs/agents/learning-loop.md`](docs/agents/learning-loop.md).

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
