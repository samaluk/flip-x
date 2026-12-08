---
title: 'shadcn UI SDK updates install the cn package in existing projects'
severity: 'minor'
target: 'shadcn'
---

### Expected Behavior

Adding UI SDK components should use the utils alias already defined in components.json.

### Current Behavior

The UI SDK Nova registry items tell shadcn 4.24.1 to install cn from npm and import it directly. That leaves an extra dependency and skips the project’s existing Tailwind-aware class merge.

### Minimal Reproducible Example

In a Nova project with an existing Tailwind-aware helper, set style to ui-sdk-nova and run pnpm exec shadcn add button --view. The output includes an import from cn. Applying the command adds cn as a dependency.

### Possible Solution

Use the configured utils alias when the project already has a cn helper.
