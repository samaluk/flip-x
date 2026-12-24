---
title: 'Tear reports no-quiet when `convex-test` lazily imports a function module'
severity: 'minor'
target: 'anomalyco/tear'
---

## What happened

Under `clock: "virtual"`, the first call to a Convex function failed with `no-quiet`, naming an unrelated 16 ms timer. `convex-test` loads modules through lazy `import()` calls. Tear does not count that file I/O as pending work, so the app looked quiet while the request was still waiting.

## Workaround

Import every module once before the first trial and give `convex-test` loaders that return it. See `loadModules` in `tests/tear/sync-backend.ts`.

## Expected

The error mentions untracked I/O as a possible cause.
