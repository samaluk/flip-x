---
title: 'Partial package.json staging mismatches installed dependencies in hk'
severity: 'minor'
---

### Expected Behavior

Commit script changes separately from a subsequent dependency addition.

### Current Behavior

When hk hides unstaged dependency additions, pnpm rejects the staged scripts with ERR_PNPM_VERIFY_DEPS_BEFORE_RUN.

### Possible Solution

Install the staged manifest and lockfile with CI=1 pnpm install --frozen-lockfile before committing. Restore the additions and reinstall for the next commit.

### Minimal Reproducible Example

Install a new dependency, stage only a scripts change in package.json, leave the dependency and lockfile unstaged, then commit.

### Context

Splitting offline Worker tooling from the Alchemy deployment.
