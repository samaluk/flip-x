---
title: 'Vite+ migration drops shadcn lint rules from the root config'
severity: 'minor'
target: 'vite-plus'
---

### Expected Behavior

Migrating an Oxlint config preserves custom plugin rules and per-file overrides, or reports the ones it cannot migrate.

### Current Behavior

Vite+ 1.9.0 reported a successful merge of `.oxlintrc.json` into `vite.config.ts`. It kept the `@shadcn/lint` plugin and settings but dropped all six `shadcn/*` rules and replaced both rule override objects with empty objects.

### Minimal Reproducible Example

On Flip-x commit `1fd9bce4cfdee87fca7316e9b7e89627c852bea8`, run `pnpm dlx --package=vite-plus@1.9.0 vp migrate --no-interactive --no-hooks --no-agent --no-editor`. Compare `git show HEAD:.oxlintrc.json` with the generated `lint` block.

### Context

The shadcn rules are blocking UI gates. I restored them and their overrides in the migrated config.
