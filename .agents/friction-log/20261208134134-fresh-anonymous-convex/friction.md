---
title: 'Fresh anonymous Convex test deployments need a PostHog token'
severity: 'minor'
issue: 'samaluk/flip-x#1263'
---

### Expected Behavior

The local setup in `docs/testing.md` prepares an anonymous Convex backend for `test:e2e` on a fresh worktree.

### Current Behavior

The initial sync exits before Playwright starts because `convex.config.ts` requires `POSTHOG_PROJECT_TOKEN`. The local setup instructions omit this variable. The local backend also exits with `convex dev --once`.

### Possible Solution

Start `CONVEX_AGENT_MODE=anonymous pnpm exec convex dev --until-success` in the test worktree. After the output confirms the anonymous loopback backend, run `CONVEX_AGENT_MODE=anonymous pnpm exec convex env set POSTHOG_PROJECT_TOKEN phc_preview_deploy_placeholder` from the same worktree. The deployment retries and syncs successfully.

### Minimal Reproducible Example

With no `.env.local` or Convex deployment credentials in a fresh worktree, run `CONVEX_AGENT_MODE=anonymous pnpm exec vp run test:e2e --grep 'create, join, start, and hit'`.

### Context

This blocked the first local run of the mobile footer regression.
