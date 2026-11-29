---
title: 'Fallow 3.50.0 staged audit cannot read symlinked snapshot dependencies'
severity: 'minor'
target: 'fallow-rs/fallow'
---

## Expected Behavior

`fallow audit --staged` checks the Git index with complete type-aware evidence when the checkout's dependencies are installed.

## Current Behavior

Fallow 3.50.0 symlinks `node_modules` from the original checkout into its staged snapshot. The type-aware checker rejects reads outside the snapshot, including the targets of those links. With `typeAware.require: "complete"`, the resulting `TS2688` for `@testing-library/jest-dom` fails the audit even when the staged change is only documentation.

## Possible Solution

Give the staged audit a dependency view inside its read scope without relaxing the checker boundary. Flip-x temporarily hard-links its installed dependency files inside a disposable index snapshot and audits against HEAD with the same Fallow config and coverage.

## Minimal Reproducible Example

On #1208's original 3.50.0 head, install dependencies with the frozen lockfile, generate coverage, and stage a change to a tracked Markdown file. Run `FALLOW_COVERAGE="$PWD/coverage/coverage-final.json" pnpm exec fallow audit --staged --coverage-root "$PWD"`. The ordinary changed-file audit does not have the same missing-type diagnostic.

## Context

The staged audit blocked commits while addressing Pullfrog's version-stamped skill pointer finding.
