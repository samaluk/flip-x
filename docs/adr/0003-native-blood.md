# 3. One native Blood process owns a table from creation to scoring

This decision for [#1393](https://github.com/samaluk/flip-x/issues/1393)
supersedes [the engine bridge](0001-blood-game-engine.md) and
[the match Worker](0002-durable-object-matches.md).

## Decision

At [the pinned blood-web revision](https://github.com/anomalyco/blood-web/tree/49f7dca595840836a4edbdd2894113de9f5e3cd0),
Worker actions expose neither Durable Object bindings nor WebSocket upgrades.
A native Blood process can own the room, acknowledge durable moves and track
connections in one place. It serves HTTP and WebSockets on the same port.
The server and browser import the rules as typed Blood modules.

A single process holds the room directory lock. Each accepted move replaces the
room file and its five-minute receipts together before the server acknowledges
it. A failed write evicts the cached copy. Loading a room checks its deck, scores,
phase and seats. Presence starts empty after a restart and expires after 25
seconds of silence.

The game version guards decisions. A separate revision also tracks the roster,
so joining leaves the current turn valid. Each viewer gets a snapshot with their
own permissions. The deck order, session digests, entropy and receipts stay private.

## Browser

The browser uses the stock blood-web island runtime with a Blood WebAssembly
module. Same-origin fetch supports boot and multiplayer. A table holds a single
conditional HTTP watch until the cursor changes or ten seconds pass. A move
cancels the watch. The client resumes from the acknowledged snapshot and retries
lost submissions with the same ID.

The browser and server use the same blood-web revision in the
[workspace lock](../../blood/package.lock). The server embeds the runtime and
serves its content-hashed bundles. Keep the [runtime license](../../blood/_generated/blood-web.LICENSE), the
[Lucide license](../../blood/web/lucide.LICENSE) and the
[Geist license](../../blood/web/fonts/OFL.txt) with their assets.

## Rollout

Merging changes the source and checks. The Worker deployment job is retired and
[Vercel Git deployments are disabled](../../vercel.json). Leave the existing
Worker, Durable Objects, Alchemy state, Vercel deployment and Convex rollback
resources intact. The native server has no production deployment configured.

Existing Blood room files stay in `blood/.rooms/` by default. The client retains
its browser storage keys on the same origin. Worker rooms, old match links and
pending commands cannot be transferred by switching hosts. Before routing traffic,
drain old games or migrate and validate them separately. Keep old links and live
sessions on their original host and preserve a rollback path. A rollback must
also account for moves made on the new host.

A public installation needs a TLS reverse proxy preserving the Host header,
WebSocket upgrades and long polling, plus private persistent storage and backups.
Set `FLIPX_DATA` to the volume directory and `FLIPX_ORIGIN` to the public HTTPS
origin. One writer owns that directory. Running on multiple hosts would require
explicit room ownership.
