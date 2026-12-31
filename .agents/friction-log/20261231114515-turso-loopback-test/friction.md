---
title: 'Turso loopback test can read mock.log before the helper creates it'
severity: 'minor'
---

## Expected Behavior

The delayed Turso read check waits for its mock server to announce a port.

## Current Behavior

In `blood/scripts/loopback.sh`, the background helper opens `mock.log` while the parent starts polling it. If the parent runs first, `sed` reports “No such file or directory” and the suite exits with status 2 before the retry loop can wait.

## Possible Solution

Create the empty log in the parent before launching the helper, as the runner already does for `host.log`.

## Minimal Reproducible Example

Run `./blood/flipx turso` on Linux x86-64. To force the timing, wrap the entire redirected `CHECK_PHASE=delayed` command in a background subshell with a short sleep before the redirection.

## Context

The first local run failed after the Host and Origin checks. An unchanged rerun passed the stalled read check.
