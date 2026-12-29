---
title: 'Docker visual tests leave root-owned Vite cache files that block staged Fallow'
severity: 'minor'
issue: 'samaluk/flip-x#1370'
---

### Expected Behavior
Running visual tests leaves the checkout usable by the developer.

### Current Behavior
With rootful Docker, the next commit failed because staged Fallow could not hard-link 105 root-owned Vite cache files.

### Possible Solution
Use a separate Vite cache in the container or run it with the checkout owner’s UID and GID.

### Minimal Reproducible Example
Run SKIP_VRT_DOCKER_INSTALL=1 pnpm exec vp run test:vrt using rootful Docker. Check ownership under node_modules/.vite and run the staged Fallow check.

### Context
All 20 visual tests passed. Restoring ownership of just the root-owned Vite cache entries fixed the hook.
