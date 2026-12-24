---
title: '`env.evict` cuts hibernated WebSockets that the docs say stay open'
severity: 'minor'
target: 'anomalyco/tear'
---

## What happened

The Cloudflare guide says eviction keeps an object's hibernated WebSockets. The adapter does keep them, but `env.evict` in `tear test` and in `openSystem` (0.4.0) first cuts every connection of the node. The object still believes its sockets are open, the client is never told, and frames in both directions vanish until a heartbeat gives up. Real workerd keeps the sockets (`unsafeEvictDurableObject(..., { webSockets: 'hibernate' })`).

## Workaround

The action `{ worker: { kind: 'reset-isolate', isolate: 'MatchRoom' } }` drops the object's memory and keeps its sockets. `env.evict` is still useful as a connection that dies silently.

## Expected

`env.evict` keeps hibernated sockets, or the guide says that it doesn't.
