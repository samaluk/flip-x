---
title: 'Staged Fallow estimates complexity after moving a covered function'
severity: 'minor'
issue: 'samaluk/flip-x#1371'
---

## Expected Behavior

The staged check uses current coverage for edited browser bindings.

## Current Behavior

After a function changes location, the staged check can report an estimated CRAP score even when the tests exercise the function. The hook consumes the existing coverage file. A passing UI suite alone leaves that file unchanged.

## Possible Solution

When the output says estimated coverage, rerun the coverage suite before deciding whether the function needs a refactor.

## Minimal Reproducible Example

Run coverage at d5140a3. Stage the changes from 89f56b9, then run the staged Fallow audit. Refresh with `pnpm exec vp run test:coverage` and repeat the audit on the same index.

## Context

The first audit reported estimates of 56.3 for draw and 31.6 for property. The same changes passed after the coverage run.
