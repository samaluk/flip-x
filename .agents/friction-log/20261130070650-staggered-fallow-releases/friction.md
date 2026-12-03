---
title: 'Staggered Fallow releases let Renovate open a companion-only PR'
severity: 'minor'
issue: 'samaluk/flip-x#1213'
---

## Expected Behavior

Renovate updates the Fallow CLI, TypeScript companion, and GitHub Action together.

## Current Behavior

The companion reached the 24-hour release-age cutoff first, and Renovate opened #1211 with only that update. The 3.50.0 CLI requires an exact-version companion and cannot use the 3.51.0 protocol, so the Fallow gate exited with a missing-companion error.

## Possible Solution

Group the three artifacts by normalized target version and use `minimumGroupSize: 3` per release. A count alone allows an older base to mix eligible upgrades from different releases.

## Minimal Reproducible Example

The original #1211 head, `203665d`, pins `fallow` at 3.50.0 and `fallow-type-aware` at 3.51.0. After installing the frozen lockfile, run `pnpm exec fallow type-aware status --format json` and `pnpm fallow:full`.

The count-only rule at `34f42af` also forms one branch when Renovate 44.262.1 groups eligible updates from a 3.49.0 base to CLI 3.50.0, companion 3.51.0, and Action v3.50.0. With the target version in the group slug, neither group reaches three updates.

## Context

The dependency PR needed manual version alignment after the CLI and Action became eligible.
