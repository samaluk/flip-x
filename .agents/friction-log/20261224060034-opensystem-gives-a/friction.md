---
title: '`openSystem` gives a `cloudflare()` host the real clock'
severity: 'major'
target: 'anomalyco/tear'
---

## What happened

A system with `cloudflare({ runtime: builtins() })` and `js()` hosts ran on virtual time under `tear test`. Under `openSystem()` from `@anomaly/tear/dst` (0.4.0), `Date.now()` inside the Durable Object returned the wall clock while the `js()` hosts and `nowNs()` stayed virtual. An expiry stamped by the object was days away from the test's clock, with `TEAR_DET` unset and with `TEAR_DET=0`.

## Workaround

Don't replay with `openSystem`. `tests/traces/traces.system.ts` is a system that offers one choice per step, so `tear test` plays a recorded trace on the right clock.

## Expected

Both drivers put every host on the same virtual clock.
