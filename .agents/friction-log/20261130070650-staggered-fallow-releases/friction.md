---
title: 'Staggered Fallow releases let Renovate open a companion-only PR'
severity: 'minor'
---

## Expected Behavior

Renovate updates the Fallow CLI, TypeScript companion, and GitHub Action together.

## Current Behavior

The companion reached the 24-hour release-age cutoff first, and Renovate opened #1211 with only that update. The 3.50.0 CLI requires an exact-version companion and cannot use the 3.51.0 protocol, so the Fallow gate exited with a missing-companion error.

## Possible Solution

Set `minimumGroupSize: 3` on the existing Fallow group so it waits for all three entries.

## Minimal Reproducible Example

The original #1211 head, `203665d`, pins `fallow` at 3.50.0 and `fallow-type-aware` at 3.51.0. After installing the frozen lockfile, run `pnpm exec fallow type-aware status --format json` and `pnpm fallow:full`.

## Context

The dependency PR needed manual version alignment after the CLI and Action became eligible.
