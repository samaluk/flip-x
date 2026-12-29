# Flip-X in Blood

Run `./blood/flipx dev` from the repository root and open `http://127.0.0.1:4317`.
Use a second browser profile to join as a different player. Tabs in the same
profile share the anonymous seat, player name, color and language in local storage.
Use `PORT=0` to pick a free loopback port.

## Build and verify

Run `./blood/flipx verify` from the repository root with Git, mise, Clang 16+, LLD
and a local Chromium, Chrome or chrome-headless-shell. The runner uses `CHROMIUM`
when set, then searches PATH, then looks for the newest Linux headless shell in
`${XDG_CACHE_HOME:-$HOME/.cache}/ms-playwright`. It starts the executable directly.
Verification runs the following checks sequentially and shares one release build.

| Command | Coverage |
| --- | --- |
| `./blood/flipx check` | Type checking, lint, source checks and catalog parity |
| `./blood/flipx test` | Native tests and every card in the five recorded shuffles |
| `./blood/flipx loopback` | Two clients, HTTP watches, WebSocket bursts, persistence and restart |
| `./blood/flipx e2e` | Loopback checks and a bilingual Chromium match with two profiles, offline retry, blocked storage and reload |
| `./blood/flipx visual` | Fixed tables, late entry, all card families, a full room, motion preferences and pixel comparisons |

The native Blood driver uses Chromium's DevTools protocol for keyboard and pointer
input, accessibility checks and screenshots. Each run uses ephemeral loopback ports,
private room data and temporary browser profiles. The visual suite creates valid
rooms before the server starts. There is no fixture route on the server.

Screenshots land in `blood/dist/screens/`. Compare them with the two Linux Chrome
161 [reference images](checks/fixtures/) before updating either baseline. Both
dimensions must match. At most 0.5% of pixels may differ by more than 48 in
any RGBA channel.

The runner installs the locked Blood compiler and WASI SDK. It runs `blood pkg fetch`
to populate an empty package cache before running checks and builds with `--frozen`.
Set `BLOOD_CC` to the host Clang executable if it is outside your PATH.

Use `./blood/flipx build` and `./blood/flipx serve` to run the release build.
The server reads `web/`, `_generated/blood-dom.min.js` and `dist/browser.wasm`
relative to `blood/`. Set `FLIPX_ORIGIN` to an HTTP or HTTPS origin without a
trailing slash to override the invitation origin. Set `FLIPX_REVISION` to a
40-character lowercase commit hash to show a build link.

## Continuous integration

The [Blood workflow](../.github/workflows/blood.yml) runs two independent checks
on pull requests and pushes to `master`. **Blood check, lint & native tests** runs
ShellCheck, `check` and `test`, then verifies both lockfiles stayed unchanged.
**Blood Chromium E2E & visual checks** runs `e2e` and `visual` with the Ubuntu
runner's Google Chrome. On failure, download `blood-screenshots` from the workflow
run within three days to inspect any screenshots captured before the failure.

## Browser

The Blood island in `browser/` uses the pinned blood-web runtime unmodified.
The content security policy permits same-origin fetch for boot and multiplayer.
Each table holds one conditional HTTP watch. A move replaces it, and the client
resumes watching from the latest snapshot in the matching acknowledgement.
On a lost reply it retries the same submission with the same ID.

Edit `messages/en.po` and `messages/es.po` together, then run `./blood/flipx messages`
and commit the generated `browser/catalog.blood`. Checks reject missing translations,
changed placeholders, stale output and changes to the runtime digest.

Clipboard denial shows a read-only field for manual copying. Browsers without a
Clipboard API can still indicate success through the runtime's copied marker
([blood-web #35](https://github.com/anomalyco/blood-web/issues/35)).
Names stay unmodified until submission. The runtime lacks IME composition
events for controlled room-code input
([blood-web #36](https://github.com/anomalyco/blood-web/issues/36)).

## Multiplayer server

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

A single process locks `blood/.rooms/` or the
directory selected by `FLIPX_DATA`. Each accepted move replaces one room file
atomically. Presence is in memory and expires after 25 seconds of silence.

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
