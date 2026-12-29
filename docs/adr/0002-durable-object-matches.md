# 2. Each match is a Cloudflare Durable Object

[ADR 3](0003-native-blood.md) supersedes this architecture in the repository.
This record describes the Worker deployed for [#1344](https://github.com/samaluk/flip-x/issues/1344).

## Decision

One SQLite-backed Durable Object owns each match. The Next.js app stays on Vercel. Players talk to
their match over one WebSocket, with the frames in `game/protocol/`.

The reason is testing. The Tear suite of #1343 drove real pages against a simulated Convex sync
protocol that ran one mutation at a time. The backend we shipped was the part it could not explore.
Now Tear drives the Worker, the socket client, the protocol and the page that we ship.

- `game/application/match-room.ts` binds the Worker to Blood. Given a stored room, session,
  command, time and randomness, Blood returns a rejection, a remembered version, or the next room.
- `worker/match-room.ts` is the only code that touches storage and sockets. A match is **one stored
  value** that holds its state and its recent replies, so a move and the memory of having made it are
  saved together, in one billed row.
- Between loading and saving, the room awaits nothing. Only storage holds other requests back in a
  Durable Object, so any other `await` there would let a second command decide from the same version.
- The client sends every unanswered request again after reconnecting, under the same id. A match
  remembers replies for five minutes, as before.
- The room sends the new table before the reply. That made the client's guard against clicking
  between a reply and its table unnecessary, and it is gone.
- Presence is a heartbeat every 10 s and a 25 s timeout, as before. It is part of the snapshot now.

`workerd` refuses to compile WebAssembly at run time. `package.json#imports` gives the Worker the
engine as a compiled module. Everything else still decodes the one committed artifact.

## Evidence

**Game behaviour is unchanged.** 1,000 random matches (67,222 commands) recorded on the Convex code
were played through the new room. Every acceptance, every rejection reason and the complete state after
every command were equal. `tests/fixtures/seeded-matches/` keeps 24 of those matches.

**Tear finds and shrinks a planted race.** `tests/tear/planted-worker.ts` awaits an analytics call
between loading and saving. Tear found it in 8 trials: a player's connection drops, the client sends
the move again, and the older save rolls the match back. The recorded trace also fails on workerd.

**It found a real bug** in the first version of the room, shrunk to 12 steps: someone who reconnected
saw a silent player as online until the next heartbeat.

**The final code holds.** 1,702 trials with 63,154 steps over the three systems ended without a failure.

**Reverted fixes are caught.** Each was undone alone:

| Undone | Found by exploration |
| --- | --- |
| #1339 double click | 3 trials |
| #1339 stale target choice | 41 trials on one of three seeds; its recorded trace always finds it |
| #1343 two lobby commands at once | 8 trials |
| #1343 repeated action cards | 5 trials |
| #1343 click before the new table | can't happen any more |
| New request id after reconnecting | 1 trial |
| Room forgets its replies | 24 trials |
| Everyone gets the host's view | 1 trial |
| Client ignores a dead connection | 68 trials |
| Client drops unanswered requests | 1 trial |

**Trials are deterministic.** 27 batches of 15 trials, each run twice on a busy machine, made the same
exchanges both times. Getting there took one fix: jsdom's `load` event raced with the test's hold on
React's rendering.

**The same traces run on real workerd.** `tests/traces/match-traces.ts` holds 12 interleavings. Each
must end the same on Tear's emulated Workers and on the bundle Wrangler builds, running on workerd.

## Compared with the Convex setup

| | Convex and #1343 | Durable Objects |
| --- | --- | --- |
| Server code Tear explores | Confect functions on `convex-test`, one at a time | The shipped Worker and objects, with their input and output gates |
| Network | 358 lines simulating Convex sync | None simulated. Tear delivers the real frames |
| Rendering | One React for all players | One process per player, painted separately |
| Time | Stood still | Heartbeats, retries and the five-minute reply lifetime pass |
| Hibernation, restarts, dead links | Not covered | Explored |
| Replay | Exact in the harness, no real backend | Exact, and cross-checked on workerd |
| Backend and E2E in CI | A cloud preview and its deploy key | Local and disposable, no account |
| Lines of multiplayer test code | 1,282 | 2,352, none of which imitates the server |
| Lines of code in the repository | 24,600 | 20,000 |
| One move, to the player (p50, p95) | 150 ms, 202 ms | 14 ms, 24 ms |
| One move, to the other player | 149 ms, 203 ms | 13 ms, 25 ms |

Latency is local, on the same machine, for 1,424 moves on each side, so it shows the cost of the backend
and not of the network. Part of the Convex time is our app loading the game engine in every function.
`tests/benchmark/match-backends/README.md` has the method, the breakdown and the limits. A room lives near
whoever created the match.

What improved the **harness**: separate processes, virtual time, faults as ordinary steps, and traces
that outlive replay tokens. Those would help any backend Tear can run. What improved the **backend**:
one atomic write per command, one ordered socket, an explicit protocol, and no simulator to keep true.

## Workers Free

| Limit per day | A two-player match for an hour (about 200 moves) | Room for |
| --- | --- | --- |
| 100,000 requests, 20 socket messages each count as one | about 60 | 1,600 match-hours |
| 100,000 rows written, one per move | about 210 | 470 match-hours |
| 13,000 GB-s, only while awake | under 6, mostly waiting for PostHog | 2,000 match-hours |

The match-hours are estimates. Not used up: the bundle is 0.6 MiB of 64, it starts in about 33 ms of 1 s, and a finished
match takes about 50 KB of 5 GB. Matches are never deleted, as before. Durable Objects on Free must be
SQLite-backed, and ours are. Free returns errors past a limit instead of charging.

## What still depends on emulation

- **The runtime.** Tear runs the Worker on Bun with an emulated platform. It accepted the run-time
  WebAssembly compilation that workerd refuses. `tests/worker` and `tests/traces` exist to catch that.
- **Interleavings on workerd.** The traces check 12 of them there, not the thousands Tear explores.
- **The clock on workerd.** Tests move `Date` forward. workerd's own timers keep real time.
- **The browser.** Pages run in jsdom. `e2e/shared-table.spec.ts` holds and loses replies in Chromium.
- **Cloudflare itself.** Local tests do not measure placement, cold starts after hibernation,
  the edge between a phone and a room, or Free plan enforcement.

## Consequences

- Moving off Convex is a one-way step for matches made after it. See
  [the cutover](../convex-cutover.md).
- The per-round event log is gone. Nothing read it except the latest event, which is kept.
- A browser keeps its seat in every match it joined. Convex only remembered the last one.
- Limits per browser session refill steadily instead of by fixed windows.
- Tear is at 0.4. `docs/testing.md` lists what we had to work around.
