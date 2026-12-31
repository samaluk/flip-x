---
title: 'Renovate Blood compiler bumps leave the workspace lock on the previous tag'
severity: 'minor'
---

## Expected Behavior

A Renovate upgrade to the Blood compiler brings the workspace package lock along so frozen builds can use the new compiler.

## Current Behavior

Renovate updates `blood/toolchain/mise.toml` and `blood/toolchain/mise.lock`. The first-party package edges in `blood/package.lock` still refer to the previous release. Both required Blood jobs stop at `blood pkg fetch` until someone regenerates the workspace lock.

## Possible Solution

Have the dependency update workflow run `blood pkg update` from `blood/` with the newly pinned compiler and include the resulting lock alongside the mise files.

## Minimal Reproducible Example

Check out the initial Renovate commit `d1975116eea1ac590c68d48b5a44c20c3ecc9303` from #1416 and run `./blood/flipx check`. Package fetch rejects the `http` lock entry because its v0.0.27 ref conflicts with the v0.0.28 toolchain.

## Context

The v0.0.26 bump in #1405 also required a manual package lock refresh. This entry tracks the recurring upgrade step.
