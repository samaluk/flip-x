# Historical migration from Convex to Workers

Production already uses the match Worker. For a routine release, follow
[Deployment](../README.md#deployment). Keep the existing Durable Objects, bindings and secrets.
Leave the import endpoint disabled. A normal update requires zero data imports.

The procedure below records the one-time transition. Its Wrangler commands refer to the retired
configuration at that revision. Its rollback section applies only to
that transition. Returning to Convex would omit matches and moves saved on Cloudflare.

## Before

1. Deploy the Worker: `pnpm exec wrangler deploy --config worker/wrangler.toml`. It serves nobody yet.
2. Give it its secrets with `pnpm exec wrangler secret put <name> --config worker/wrangler.toml`:
   `IMPORT_TOKEN`, a long random value, and `POSTHOG_PROJECT_TOKEN` if you want server events. Never set
   `ALLOW_STACKED_DECKS` there.
3. Set `NEXT_PUBLIC_MATCH_SERVER_URL` in Vercel for Production to the Worker's `https://` address.
4. Rehearse the import below against `pnpm exec vp run dev:worker`, started with
   `--var IMPORT_TOKEN:rehearsal`.

## Cutover

Pick a quiet moment. A move made on Convex after its export is lost.

1. Merge, and wait for Vercel to finish.
2. Export and import:

   ```bash
   # The repository no longer depends on Convex, and its CLI refuses to run without the package.
   mkdir convex-cli && (cd convex-cli && npm init -y && npm install convex@1.52.0)
   (cd convex-cli && npx convex export --deployment sebastian-maluk:flip-x:prod --path ../export.zip)
   unzip export.zip -d export
   IMPORT_TOKEN=... pnpm exec vp run import:convex export https://<worker address>
   ```

3. Play one new match and open one imported match.
4. Delete the token: `pnpm exec wrangler secret delete IMPORT_TOKEN --config worker/wrangler.toml`.
   Without it the import endpoint answers 404.

## Existing matches

They keep their link, lobby code, scores, cards and seats. A seat belongs to the session in the
browser's local storage, which doesn't change. Running the import again never overwrites a match that is
already there, so nobody can lose moves made on the Worker. If a new match already took
one of the old lobby codes, the import says so. That old match can then only be opened by its link.

- A tab that was open during the cutover still plays on Convex until it reloads. After that it shows
  the match as it was exported.
- A match opened between the deployment and the import says it wasn't found. Reload after the import.
- A player who joined another match later has lost their seat in the older one, because Convex kept one
  seat per browser. They can join again before the match starts.

A rehearsal with a real export of three matches (in the lobby, in round 1 and in round 3) showed all
12 player views unchanged, and each match went on with its players' own sessions.

## Rollback during the original cutover

Roll back in Vercel to the deployment before the merge. It still talks to Convex, so leave the Convex
deployment and its data alone for at least two weeks.

- Matches imported from Convex continue there from the moment of the export.
- Matches created on the Worker, and moves made there, don't exist on Convex. They stay on the Worker
  and work again after rolling forward.
- To roll forward, promote the newer deployment again. Repeat the import for matches created on Convex
  in the meantime. A match that exists on both sides keeps the Worker's version.

CI's `Backend & E2E (Convex preview)` now tests the Worker. It keeps its name because the `master` ruleset
requires it. Rename both together, and consider requiring `Multiplayer interleavings (Tear)` too.

Once nobody needs the way back, delete the Convex project, the GitHub secrets `CONVEX_DEPLOY_KEY` and
`CONVEX_TEAM_ACCESS_TOKEN`, the variable `CONVEX_TEAM_SLUG`, and
`scripts/convex-import`, the import endpoint and `NEXT_PUBLIC_CONVEX_URL` in Vercel.
Keep `POSTHOG_PROJECT_TOKEN` for Worker analytics after the cutover.
