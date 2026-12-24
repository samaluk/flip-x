---
title: '`fallow dead-code` fails with no finding when a type indexes a class method'
severity: 'minor'
target: 'fallow-rs/fallow'
---

## What happened

`fallow dead-code --fail-on-issues` printed "No issues found" and still exited 1 with "Type-aware completeness gate failed because semantic analysis was unavailable or partial".

The cause was a type such as `ReturnType<Table["observe"]>`. Fallow treats the indexed method as dynamic member access, marks the query partial, and `typeAware.require: "complete"` turns that into a failure. A method whose name is also accessed on an `any` value, such as `click` or `drop`, does the same.

## Workaround

`fallow dead-code --format json` names the method under `_meta.type_aware.candidate_decisions[].status`. Export a function and use `ReturnType<typeof fn>`, or give the method a distinct name.

## Expected

The text report names the method that made the analysis partial.
