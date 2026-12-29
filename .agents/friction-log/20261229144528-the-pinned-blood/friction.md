---
title: 'The pinned Blood compiler has no formatting command for the workspace'
severity: 'minor'
---

### Expected Behavior

A contributor can check the formatting of the Blood sources with the project toolchain.

### Current Behavior

Blood 0.0.25 has no implemented formatter. This prevents a parser-aware formatting check across the app, server and rules.

### Possible Solution

Adopt the upstream formatter when it is available and verify that reformatting the generated catalog preserves deterministic output. Until then the project checks whitespace separately from compiler diagnostics.

### Minimal Reproducible Example

Run `blood fmt` in the workspace with the pinned compiler and inspect its unsupported command diagnostic.

### Context

The new native build and CI checks need a reproducible replacement for the previous formatter.
