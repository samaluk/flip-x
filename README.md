# flip-x

**flip-x** is an unofficial fan-made spinoff of press-your-luck card games. It is not
affiliated with, endorsed by, or sponsored by any card-game publisher. Names and
mechanics are used for homage and gameplay only.

flip-x is a shared-table web app with live turn tracking, action-card resolution, and
automatic scoring to 200 points.

## Stack

- Next.js 16
- Tailwind CSS v4, shadcn/ui
- Convex + Confect
- Effect-TS at service boundaries
- Vitest, Playwright, GitHub Actions

See [`AGENTS.md`](./AGENTS.md) for architecture and development workflow.

## Local development

```bash
mise install       # installs the pinned tools and Git hooks
pnpm install
```

On the first run, configure a local deployment in a terminal with
`pnpm exec vp run convex:dev` and stop it after sync. Run the proxy command
below if portless is down, then start the daemons.

```bash
pnpm exec vp run dev:proxy
pitchfork start --local
```

Next.js serves `https://flip-x.localhost` once Convex is ready. In a worktree,
portless prefixes the hostname with the branch name.

Use `pitchfork logs convex next` to inspect the logs and
`pitchfork stop --local` to stop the stack. For a standalone Next.js process on
`http://localhost:3000`, run `PORTLESS=0 pnpm exec vp run dev`.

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
pnpm exec vp run test              # engine, infra, contract, ui, confect
pnpm exec vp run test:backend      # Convex smoke (local deployment by default)
pnpm exec vp run test:e2e          # Playwright
pnpm exec vp run ci:local          # pre-PR check
```

## Deployment

Configure in your Convex and Vercel dashboards:

- **Vercel:** `NEXT_PUBLIC_CONVEX_URL` (production Convex deployment URL)
- **Convex:** `POSTHOG_PROJECT_TOKEN` and other backend env vars via `npx convex env set`
- **PostHog (optional):** `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, build-time source map vars

## License

MIT — see [`LICENSE`](./LICENSE).
