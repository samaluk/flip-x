# Moving production from Convex to Workers

Nothing here has been done yet. Merging to `master` starts it, because Vercel deploys `master`. Until
`NEXT_PUBLIC_MATCH_SERVER_URL` is set in Vercel, production builds of this branch fail on purpose and
the current app stays up.

## Before

1. Deploy the Worker: `pnpm exec wrangler deploy --config worker/wrangler.toml`. It serves nobody yet.
2. Give it its secrets with `pnpm exec wrangler secret put <name> --config worker/wrangler.toml`:
   `IMPORT_TOKEN`, a long random value, and `POSTHOG_PROJECT_TOKEN` if you want server events. Never set
   `ALLOW_STACKED_DECKS` there.
3. Set `NEXT_PUBLIC_MATCH_SERVER_URL` in Vercel for Production to the Worker's `https://` address.
4. In GitHub, change the required checks: `Backend & E2E (Convex preview)` is now
   `Match Worker & E2E`, and `Multiplayer interleavings (Tear)` is new. A pull request can't merge while
   it waits for a check that no longer exists.
5. Rehearse the import below against `pnpm exec vp run dev:worker`, started with
   `--var IMPORT_TOKEN:rehearsal`.

## Cutover

Pick a quiet moment. A move made on Convex after its export is lost.

1. Merge, and wait for Vercel to finish.
2. Export and import:

   ```bash
   npx convex export --prod --path export.zip && unzip export.zip -d export
   IMPORT_TOKEN=... pnpm exec vp run import:convex export https://<worker address>
   ```

3. Play one new match and open one imported match.
4. Delete the token: `pnpm exec wrangler secret delete IMPORT_TOKEN --config worker/wrangler.toml`.
   Without it the import endpoint answers 404.

## Existing matches

They keep their link, lobby code, scores, cards and seats. A seat belongs to the session in the
browser's local storage, which doesn't change. Running the import again never overwrites a match that is
already there, so nobody can lose moves made on the Worker.

- A tab that was open during the cutover still plays on Convex until it reloads. After that it shows
  the match as it was exported.
- A match opened between the deployment and the import says it wasn't found. Reload after the import.
- A player who joined another match later has lost their seat in the older one, because Convex kept one
  seat per browser. They can join again before the match starts.

A rehearsal with a real export of three matches (in the lobby, in round 1 and in round 3) showed all
12 player views unchanged, and each match went on with its players' own sessions.

## Rollback

Roll back in Vercel to the deployment before the merge. It still talks to Convex, so leave the Convex
deployment and its data alone for at least two weeks.

- Matches imported from Convex continue there from the moment of the export.
- Matches created on the Worker, and moves made there, don't exist on Convex. They stay on the Worker
  and work again after rolling forward.
- To roll forward, promote the newer deployment again. Repeat the import for matches created on Convex
  in the meantime. A match that exists on both sides keeps the Worker's version.

Once nobody needs the way back, delete the Convex project, the GitHub secrets `CONVEX_DEPLOY_KEY`,
`CONVEX_TEAM_ACCESS_TOKEN` and `POSTHOG_PROJECT_TOKEN`, the variable `CONVEX_TEAM_SLUG`, and
`scripts/convex-import`, the import endpoint and `NEXT_PUBLIC_CONVEX_URL` in Vercel.
