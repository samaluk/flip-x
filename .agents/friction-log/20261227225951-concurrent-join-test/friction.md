---
title: 'Concurrent join test can time out during parallel local builds'
severity: 'minor'
issue: 'samaluk/flip-x#1382'
---

## Expected Behavior

The local workerd suite completes the simultaneous final-join requests and checks both replies for each player.

## Current Behavior

With several compiler and test jobs running at once, the test at `tests/worker/match-server.test.ts:261` hit its five-second limit at 5,011 ms. All 22 Worker tests passed unchanged when run after compilation. The suite took 17.00 seconds in the first run and 8.64 seconds in the second.

## Possible Solution

Run the Worker suite separately from heavy compilation when diagnosing this timeout. Keep the existing timeout and duplicate-reply assertions.

## Minimal Reproducible Example

On a busy local machine, run `pnpm exec vp run test:worker` alongside `ci:local`, a cold Blood build, `engine:test` and `test:tear`. Compare with the same Worker command after the builds finish. Reproduction depends on machine load.

## Context

This occurred while checking #1380 on isolated local storage. The timeout occurred before the acceptance assertions ran.
