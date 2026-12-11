---
title: 'Confect 11 migration notes omit renamed types used by custom test harnesses'
severity: 'minor'
target: 'rjdellecese/confect'
---

The Confect 11 migration notes identify the replacement types for a custom test harness that calls `RegisteredConvexFunction.mutationLayer`.

### Current Behavior

After passing generated `tableNames`, a custom harness still fails TypeScript compilation because `RegisteredConvexFunction.MutationServices`, `DataModel.FromSchema`, and `DataModel.ToConvex` are no longer exported. The migration example covers the built-in `TestConfect.layer` but leaves these type changes implicit.

### Possible Solution

Document `Handler.MutationServices`, `DataModel.FromDatabaseSchema`, and `DataModel.ToConvexDataModel` alongside the `mutationLayer` signature change.

### Minimal Reproducible Example

Upgrade `@confect/server` from 10.6.0 to 11.1.0 and typecheck a custom test harness that annotates the handler and Convex context with the three v10 types above.

### Context

The Vitest suite transpiled the harness successfully after the runtime migration. A separate TypeScript pass surfaced the missing type exports.
