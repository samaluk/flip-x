# Verification

Run `./blood/flipx verify` from the repository root with Git, mise, Clang 16+, LLD
and a local Chromium, Chrome or chrome-headless-shell. The runner uses `CHROMIUM`
when set, then searches PATH, then looks for the newest Linux headless shell in
`${XDG_CACHE_HOME:-$HOME/.cache}/ms-playwright`. It starts the executable directly.
Verification runs the following checks sequentially and shares one release build.

| Command | Coverage |
| --- | --- |
| `./blood/flipx check` | Blood skill, types, lint, translations, design tokens, source inventory and locked runtime packages |
| `./blood/flipx check-skill` | Compare the committed skill with the compiler pin and its complete release bundle |
| `./blood/flipx test` | Skill refresh and drift detection, native tests, exhaustive small decks, replay, storage faults and five recorded shuffles |
| `./blood/flipx build` | Optimized native server and stripped browser WebAssembly |
| `./blood/flipx loopback` | Two clients, HTTP watches, WebSocket bursts, persistence and restart |
| `./blood/flipx turso` | Linux x86-64 with curl, ss and xz. Download checksum-pinned sqld 0.24.32, play through a round, reject a stale writer and restart against the same temporary database |
| `./blood/flipx e2e` | Loopback checks and a bilingual Chromium match with two profiles, offline retry, blocked storage and reload |
| `./blood/flipx visual` | Fixed tables, late entry, all card families, a full room, motion preferences and pixel comparisons |

The native Blood driver uses Chromium's DevTools protocol for keyboard and pointer
input, accessibility checks and screenshots. Each run uses ephemeral loopback ports,
private room data and temporary browser profiles. The visual suite creates valid
rooms before the server starts. There is no fixture route on the server.

Screenshots land in `blood/dist/screens/`. Compare them with the two Linux Chrome
161 [reference images](../blood/checks/fixtures/) before updating either baseline. Both
dimensions must match. At most 0.5% of pixels may differ by more than 48 in
any RGBA channel.

The runner installs the locked Blood compiler and WASI SDK. It runs `blood pkg fetch`
to populate an empty package cache before running checks and builds with `--frozen`.
Set `BLOOD_CC` to the host Clang executable if it is outside your PATH.

## Continuous integration

The [Blood workflow](../.github/workflows/blood.yml) runs two independent checks
on pull requests and pushes to `master`. **Blood check, lint & native tests** runs
ShellCheck, `check` and `test`, then verifies both lockfiles stayed unchanged.
**Blood Chromium E2E & visual checks** runs `e2e`, `turso` and `visual` with the Ubuntu
runner's Google Chrome. On failure, download `blood-screenshots` from the workflow
run within three days to inspect any screenshots captured before the failure.

Keep domain, server and browser state tests in their respective packages.
Put cross-process and browser journeys in [checks](../blood/checks/).
See [testing principles](testing-principles.md) for how to choose a test.
