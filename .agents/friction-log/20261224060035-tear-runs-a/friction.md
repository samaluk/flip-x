---
title: 'Tear runs a Worker host about six times slower with its native shim'
severity: 'minor'
target: 'anomalyco/tear'
---

## What happened

Six trials of the Durable Object system took 12.3 s, and 2.1 s with `TEAR_DET=0` (0.4.0, Linux x64). Nearly all of the difference was CPU time in the `cloudflare()` host and grew with each game command. The same seeds found the same failure, and tokens replayed the same with the shim on and off.

## Workaround

`scripts/tear.sh` sets `TEAR_DET=0`. The shim covers SQLite's own clock and randomness, which this app never uses.

## Expected

The guide mentions the cost, or a host can opt out of the shim.
