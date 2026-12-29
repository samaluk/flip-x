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

Vercel builds the client on each push to `master`. After the static, build and Worker jobs pass,
GitHub Actions deploys the same revision to Cloudflare with [Alchemy](./alchemy.run.mts).
Merging a PR triggers that push. Deployments run one at a time. The two services release
independently, so keep protocol changes compatible during rollout.

Alchemy adopts `flip-x-matches` in place. Keep the existing workers.dev address in Vercel's
`NEXT_PUBLIC_MATCH_SERVER_URL`. The original v1 SQLite classes MatchRoom, LobbyCode and
SessionLimits keep their binding names. There is no import or planned data reset.
Alchemy stores deployment state in a separate `flip-x-alchemy-state` Worker and SQLite
Durable Object on the same Free account. The first deployment provisions both.

Keep the following values in Infisical Cloud, project `flip-x`, environment `prod`, at the root.
The deploy job checks that its SHA is still the tip of `master` before fetching secrets.
It uses GitHub OIDC with audience `flip-x-worker`. The `flip-x-master-deploy` machine identity
has the Viewer role only in this project. Its trust policy requires a push to `master` in
`samaluk/flip-x` from `.github/workflows/ci.yml`. Keep the identity ID and trust policy in sync
if the workflow moves. GitHub stores no deployment secrets.

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Account owning the existing Worker |
| `CLOUDFLARE_API_TOKEN` | Token scoped to that account with **Account → Workers Scripts → Edit** only |
| `ALCHEMY_PASSWORD` | Persistent random password for encrypting secrets in state |
| `ALCHEMY_STATE_TOKEN` | Separate persistent random bearer token for the state Worker |
| `POSTHOG_PROJECT_TOKEN` | Optional. Supply the existing project token to retain server analytics |

Generate the two Alchemy values independently and keep them in Infisical across runs.
No zone, DNS, KV, R2 or account discovery permissions are required.
Within [ci.yml](./.github/workflows/ci.yml), only the deploy job has `id-token: write`.
Pullfrog can also request an OIDC token, but its workflow does not match the Infisical trust policy.
Keep this project dedicated to Worker deployment. Never set `IMPORT_TOKEN` or `ALLOW_STACKED_DECKS` in production.

For an offline check, run `pnpm exec vp run build:worker`. This extracts the committed engine
and writes the JS and Wasm modules to `dist/worker`. Alchemy uploads those modules without
rebundling. After release, compare the Cloudflare deployment with the Actions run and the
Vercel response at `/version.json` with the merged commit. If deployment fails, correct the
configuration and rerun the failed job on the current `master` revision.

Optional client PostHog settings include `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`
and the build-time source map variables.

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
