---
title: 'Tear trace hosts time out when browser suites exhaust local memory'
severity: 'minor'
issue: 'samaluk/flip-x#1395'
---

## Expected Behavior

Recorded match interleavings finish on Tear and workerd while verifying a local UI change.

## Current Behavior

On a 16 GiB Linux host, overlapping the Chromium E2E run, Docker visual tests and trace suite exhausted 8 GiB of swap. Twelve trace cases failed, with Tear reporting host timeouts on open, turn or settle. The run took 128 seconds. The same 28 cases passed in 28 seconds when run alone.

## Possible Solution

Run the browser suites and traces sequentially on memory-constrained hosts. Keep the existing timeouts and assertions.

## Minimal Reproducible Example

Run `pnpm exec vp run test:traces` alongside `pnpm exec vp run test:e2e` and `pnpm exec vp run test:vrt` on a loaded host. Check available memory and swap, then run traces alone. Reproduction depends on other workloads.

## Context

This happened during local verification of #1393. All three Tear systems also passed their 25 trials separately.
