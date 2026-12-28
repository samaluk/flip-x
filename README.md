# flip-x

**flip-x** is an unofficial fan-made spinoff of press-your-luck card games. It is not
affiliated with, endorsed by, or sponsored by any card-game publisher. Names and
mechanics are used for homage and gameplay only.

flip-x is a shared-table web app with live turn tracking, action-card resolution, and
automatic scoring to 200 points.

**Play it at [flip-x-lake.vercel.app](https://flip-x-lake.vercel.app).**

## Stack

- Next.js 16
- Tailwind CSS v4, shadcn/ui
- Cloudflare Workers and Durable Objects
- Effect-TS at service boundaries
- Vitest, Playwright, Tear, GitHub Actions

See [`AGENTS.md`](./AGENTS.md) for architecture and development workflow.

## Local development

```bash
mise install       # installs the pinned tools and Git hooks
pnpm install
```

Run the proxy command below if portless is down, then start the daemons.

```bash
pnpm exec vp run dev:proxy
pitchfork start --local
```

Next.js serves `https://flip-x.localhost` once the match Worker is ready. Neither needs an account. In a worktree,
portless prefixes the hostname with the branch name.

Use `pitchfork logs worker next` to inspect the logs and
`pitchfork stop --local` to stop the stack. For a standalone Next.js process on
`http://localhost:3000`, run `PORTLESS=0 pnpm exec vp run dev`
next to `pnpm exec vp run dev:worker`.

The `hk` pre-commit hook formats staged files and runs the fast lint, i18n, and
React Doctor checks. Pre-push adds the broader lint, Fallow, test, and design gates.
Run either hook directly with `hk run pre-commit` or `hk run pre-push`. If `hk`
is installed globally, `mise install` reuses that setup instead of installing a
duplicate repository hook. Existing clones should rerun `mise install` to
register the new commit-msg hook. See [`docs/git-hooks.md`](./docs/git-hooks.md) for setup,
behavior, and migration details.

## Testing

See [`docs/testing.md`](./docs/testing.md). Quick commands:

```bash
pnpm exec vp run test              # engine, infra, contract, ui, match
pnpm exec vp run test:worker       # the match Worker on workerd
pnpm exec vp run test:traces       # recorded multiplayer interleavings
pnpm exec vp run test:e2e          # Playwright
pnpm exec vp run ci:local          # pre-PR check
```

## Deployment

Production uses Cloudflare's Free plan and Vercel. Vercel builds the client from `master`.
For a Worker update, deploy the same merged revision to the existing `flip-x-matches` service.
Keep the v1 SQLite bindings for MatchRoom, LobbyCode and SessionLimits. Existing matches,
lobby claims and session limits stay in place. No import or new migration is needed.

After release, check the active Cloudflare version against the Worker deployment record
and compare the Vercel response at `/version.json` with the merged commit.

- **Worker:** `pnpm exec wrangler deploy --config worker/wrangler.toml`, with an optional
  `POSTHOG_PROJECT_TOKEN` secret
- **Vercel:** `NEXT_PUBLIC_MATCH_SERVER_URL` (the Worker's address)
- **PostHog (optional):** `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, build-time source map vars

See the historical one-time migration from Convex in [`docs/convex-cutover.md`](./docs/convex-cutover.md).

The footer shows the commit embedded in the build loaded in that tab. Vercel Git
deployments use `VERCEL_GIT_COMMIT_SHA` from the `samaluk/flip-x` GitHub repository
when system environment variables are enabled. On other hosts or in CI, set
`BUILD_COMMIT_SHA` at build time to the full 40-character SHA of the public
`samaluk/flip-x` commit being built. With no valid SHA, the footer says the build
is unavailable and `/version.json` returns `{"sha":null}`.

For the build a domain currently serves, request `/version.json` directly with
`curl` over HTTPS. It returns the full SHA with `Cache-Control: no-store`.
Using `curl` bypasses browser caches and service workers. If the result differs
from the footer, the tab can still be showing an older build.

## License

MIT — see [`LICENSE`](./LICENSE).
