# Convex and Durable Objects, side by side

Compares the last commit on Convex (`2bfdc8d`) with the Durable Object Worker of
[#1344](https://github.com/samaluk/flip-x/issues/1344), on one machine and over loopback. Every
measured request stays on loopback, with disposable data and no account.

## Result

Measured on 2026-12-24, at `f2727f9`: ten alternating pairs, 1,424 identical commands per backend, 100 ms
between commands. Times are in milliseconds from the moment a player sends a command.

| | Convex p50 | Convex p95 | Worker p50 | Worker p95 | n each |
| --- | --- | --- | --- | --- | --- |
| **The opponent's app has the new table** | 149.2 | 203.1 | 13.4 | 24.5 | 1,424 |
| The sender's app has the new table | 149.5 | 202.3 | 13.5 | 24.4 | 1,424 |
| The server's answer arrives (acknowledgement) | 104.8 | 137.8 | 14.0 | 25.1 | 1,424 |
| Cold: the opponent sees the first command after a restart | 134.7 | 203.7 | 18.1 | 44.3 | 20 |
| Cold: both players reconnect after a restart | 158.4 | 205.9 | 16.6 | 21.8 | 20 |

- The Worker won every pair. Its median was 9.6 to 18.4 times lower and its p95 3.6 to 14.2 times lower.
- The slowest Worker command (78 ms) was faster than the fastest Convex command (95 ms).
- Which backend ran first made no visible difference.
- Every game ended in the state that the game engine predicts, for both players, on both backends.

## Where the time goes

Single runs that change one thing each, to the opponent's app (`results/breakdown.json`):

| p50, p95 | Disk, no pause | Disk, 100 ms pause | Memory, no pause | Memory, 100 ms pause |
| --- | --- | --- | --- | --- |
| Convex | 114, 144 | 152, 192 | 97, 117 | 131, 161 |
| Worker | 11, 15 | 13, 23 | 1.6, 2.3 | 6.6, 9.2 |

- **Most of the Worker's time is the disk.** It holds a table back until the write is saved. Convex also
  gets faster in memory, by a similar number of milliseconds, so neither side skips that cost.
- **Convex's time is mostly compute**: 229 ms of server CPU per command, against 5.5 ms.
- **Part of that is how our app used Convex.** A minimal Convex app that saves one small document took
  43 ms (p95 56). Loading the game engine in each function, as our app did, raised it to 111 ms (p95 148).
  A leaner Convex app could have closed much of the gap, but that floor is still above the Worker's 13 ms.
- **Pauses make both slower**, probably because idle cores and caches cool down. Players pause, so the
  comparison has pauses.

## What this doesn't show

- **Production latency.** Network distance adds to both sides and shrinks the ratio. Hosted Convex and
  Cloudflare run on other hardware with other storage, and neither was measured.
- **A Cloudflare cold start.** "Cold" restarts the local server on a stored match, with the files still in
  the system's cache. Placement and waking from hibernation on Cloudflare are unmeasured.
- **Rendering.** Times end when the client library hands over the table, before React draws it.
- **Load.** One match with two players at a time.
- **A quiet machine.** This was a desktop with other services running (load 1.6 to 6). The Worker's p95
  ranged from 12 to 63 ms between pairs. The first trial pair, not counted here, had 76 ms.
- **Independent samples.** Commands of one game share a server, so trust the ranges between pairs more
  than the sample count.

## How it is measured

Each run starts a fresh server, plays one game that isn't counted, then plays two that are. Both runs of a
pair play the same seeded games, and the order flips every pair. Only one server runs at a time, on the
same four physical cores. Both players share one Node process on the other two cores.

Each side uses its own client library, minified for production. The clock starts before the command goes to
that library. It stops when the opponent's library hands over a table with the next version, which on
Convex is the subscription's update and not the mutation's reply.

## Run it again

Needs pnpm, Bun, Linux (`taskset`, `ss`) and free ports 3950, 3951 and 8950. A busy port is an error. The
scripts never stop a server they didn't start.

```bash
cd tests/benchmark/match-backends
./prepare.sh                                   # builds both sides in $TMPDIR/bench-1344
node compare.mjs 10 100                        # pairs, pause in ms: about 11 minutes
node report.mjs results/pairs-think-100.json   # the full table
node breakdown.mjs                             # about 3 minutes
```

`BENCH_WORK` and `BENCH_RESULTS` choose other folders. The Convex CLI picks its newest local backend, so a
later run may use another release than `precompiled-2026-12-21-26984c6`. Preparing needs the internet for
packages and that backend.
