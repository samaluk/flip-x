---
title: 'Convex dev --once stops the backend before local suites connect'
severity: 'minor'
target: 'convex'
---

### Expected Behavior

The local smoke and E2E harness can use the deployment URL after the initial sync.

### Current Behavior

Convex 1.51.1 stops the anonymous local backend when `convex dev --once` exits. The runner then connects to a closed loopback port. Running a separate `convex dev` first makes another `dev --once` fail because the port is in use.

### Possible Solution

Run the suite as the command supplied to `convex dev --once --start`. The CLI then keeps the backend alive until the tests finish.

### Minimal Reproducible Example

Select an anonymous deployment with `CONVEX_AGENT_MODE=anonymous`, set the required deployment environment variables, and run `pnpm exec convex dev --once`. Check the deployment URL in `.env.local` after the process exits.
