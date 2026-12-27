---
title: 'React Doctor 0.9.23 misses React Compiler errors with project dependencies installed'
severity: 'minor'
target: 'react-doctor'
---

## Expected Behavior

A clean PR scan and the installed development checkout detect the same React Compiler settings.

## Current Behavior

React Doctor reports `hasReactCompiler: false` in the pnpm checkout and skips both compiler findings. A clean checkout without project dependencies reports `hasReactCompiler: true` and flags the unsupported finalizer and throw in the home setup hook.

## Possible Solution

Check the JSON report for compiler detection. To reproduce the PR gate locally, run a separately installed copy of the locked CLI against a clean source checkout before installing the app dependencies.

## Minimal Reproducible Example

Use Node 26.15.1 and install React Doctor 0.9.23 in a separate temporary directory. At Flip-X revision b802ea4 with base 162a68b, run that binary with `--scope changed --base origin/master --json --no-cache --no-score --blocking warning`. Compare `projects[0].project.hasReactCompiler` and `summary.errorCount` in clean and installed checkouts. The clean checkout reports two errors and the installed checkout reports zero.

## Context

The local scan passed while the GitHub pull request gate failed with two react-hooks-js/todo errors. Both scans used the same CLI version and the same Next.js configuration.
