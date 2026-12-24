---
title: 'Emulated Workers compile WebAssembly that workerd refuses'
severity: 'minor'
target: 'anomalyco/tear'
---

## What happened

`new WebAssembly.Module(bytes)` works in a `cloudflare()` host because it runs on Bun. workerd throws `CompileError: Wasm code generation disallowed by embedder`, so an app that compiles its module at run time passes every Tear test and fails on its first request in production.

## Workaround

Bundle the module (`game/engine/compiled-module.workerd.ts`) and keep a suite on real workerd (`tests/worker`, `tests/traces`).

## Expected

The adapter rejects run-time compilation as workerd does.
