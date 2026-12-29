# 3. One native Blood process owns a table from creation to scoring

This reference implementation supersedes the client bridge and Worker architecture in
[ADR 1](0001-blood-game-engine.md) and [ADR 2](0002-durable-object-matches.md) for the new app.

## Decision

At blood-web revision `49f7dca595840836a4edbdd2894113de9f5e3cd0`, Worker actions expose no
Durable Object binding or WebSocket upgrade. We use Blood's HTTP exchange and ticker with
a native WebSocket endpoint. The stock browser runtime supports fetch and cancellation,
so a browser holds one conditional watch per table. A changed cursor wakes the watch.
An unchanged watch ends after ten seconds. Presence lapses after 25 seconds of silence.

A single writer holds the room directory lock. One decision updates a private room and
its five-minute confirmation receipts together. The server acknowledges it after durable
replacement. A failed write evicts the cached copy. After a restart, stored state is checked
against deck, score, phase and seat invariants. Presence starts empty. The version guards
game decisions. The revision also tracks roster changes, so joining cannot invalidate the
current turn. Each seat receives its own permissions. Snapshots exclude sessions, future
cards, entropy and receipts.

## Browser boundary

The browser WebAssembly module is a blood-web island. Its standard lifecycle exports
operate on typed state. The executable imports the same rules directly. The stock
`blood-dom.min.js` is the only JavaScript asset. Its license is beside it, with the
Lucide license and the Geist font license under `web/fonts/`.

Same-origin fetch is needed for both boot and multiplayer. Clipboard denial exposes an
exact read-only fallback using the runtime's copied marker. Browsers without the Clipboard
API can report a misleading success through that upstream marker. Player text stays raw
until submission. The runtime lacks composition metadata for controlled room-code input.
The game has no locale date or Blob download requirement. See blood-web issues
[#34](https://github.com/anomalyco/blood-web/issues/34),
[#35](https://github.com/anomalyco/blood-web/issues/35) and
[#36](https://github.com/anomalyco/blood-web/issues/36).

## Rollout

This branch is a reference for staged additive changes. No deployment is configured.
The existing Worker, bindings, data and rollback resources remain untouched. Browser IDs
and player preferences retain their storage keys. Old Worker rooms do not load in this
file store. Before routing production traffic, drain existing matches or migrate and verify
them separately, keep old links routed to their original host, and retain the old deployment
for rollback. Idle or queued requests cannot be transferred between the two protocols.

A future public host needs a TLS reverse proxy preserving Host, WebSocket upgrades and
long-poll delivery, a persistent private volume with backups, and one writer. Configure
`FLIPX_ORIGIN` with the public HTTPS origin for invitations and `FLIPX_REVISION` with the
40-character build commit if desired. Scaling across machines requires explicit room
ownership. This design targets one host.
