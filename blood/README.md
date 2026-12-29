# Flip-X in Blood

Run `./blood/flipx verify` from the repository root with mise, Clang 16+ and LLD installed.
Use `./blood/flipx check` for type checking and lint or `./blood/flipx test` for native tests.
Run `./blood/flipx loopback` for the two-client transport and restart checks alone.
Verification runs these steps in sequence. The loopback suite builds the release
server, uses two ephemeral ports and deletes its private test directory on exit.
The runner installs the locked Blood compiler and verifies the dependency lock.
Set `BLOOD_CC` to the host Clang executable if it is outside your PATH.

The `flipx` package in `domain/` has no runtime dependencies or IO capabilities.
It carries forward the pure rules and invariant tests from `game/engine/rules/`.
This workspace builds independently so the existing match Worker and its generated
engine remain reproducible while the new app is developed.

Keep each `Room` private. It contains the deck, seat identities and unexpired receipts.
Call `Room.decide` with a session, submission, time in milliseconds and shuffle seed.
Persist the returned room as one value before acknowledging a move. Validate decoded
rooms with `Room.valid` and send each viewer only their own `Room.snapshot`.
The snapshot exposes the actions allowed at that seat. The same rules check the
actual submission even if the client sends a different command.

## Multiplayer server

`./blood/flipx dev` builds and runs the native API on `127.0.0.1:4317`.
Use `PORT=0` for an ephemeral port. A single process locks `blood/.rooms/` or the
directory selected by `FLIPX_DATA`. Each accepted move replaces one room file
atomically. Presence is in memory and expires after 25 seconds of silence.
`./blood/flipx build` builds the release binary and `./blood/flipx serve` runs it.

Send a random 32-character lowercase hexadecimal token or lowercase UUID in
`X-Flip-Session`. The server stores only its digest. All HTTP requests below use POST.

| Path | JSON body | Success |
| --- | --- | --- |
| `/api/rooms` | `Creation` | Host snapshot |
| `/api/rooms/{code}/colors` | `null` | Colors used by other players |
| `/api/rooms/{code}/move` | `Submission` | `Accepted` with the request ID, accepted version and current snapshot |
| `/api/rooms/{code}/watch` | `Cursor` or `null` | Changed snapshot or `null` after ten seconds |

On a WebSocket at `/api/live`, send `Subscribe` with the code and token, then
`Submission` messages. Only the sender receives an `Accepted` or `Refused` notice.
Other clients receive their own `State` when their cursor changes. Reconnect with
the same token and retry unanswered submissions with the same IDs for five minutes.
The accepted version stays fixed as the current snapshot advances.
