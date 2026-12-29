# Verification

Run `./flipx verify` from a clean checkout with Git, mise, Clang, LLD and a local Chromium.
The build uses the frozen workspace lock. All tests run locally.

| Command | Scope |
| --- | --- |
| `./flipx check` | Type and ownership diagnostics, native lint, source whitespace, theme tokens, runtime digest, script inventory and catalog parity |
| `./flipx test` | Native Blood tests, exhaustive small decks, generated matches, serialized replay, concurrent requests, storage faults and all five recorded shuffle orders |
| `./flipx build` | Optimized native executable and stripped browser WebAssembly |
| `./flipx e2e` | Two real WebSocket peers, HTTP delivery, server restart, full bilingual browser match, offline retry, storage denial and final reload |
| `./flipx visual` | Fixed tables covering every card family, a full room, late arrival, motion preferences, and PNG comparisons |
| `./flipx verify` | All of the above, sharing one release build |

The Chromium driver uses the DevTools protocol from native Blood. It operates the real DOM
and keyboard and reads the accessibility tree. Screenshots land in `dist/screens/`. The two
reference PNGs in [checks/fixtures](../checks/fixtures) come from Linux Chrome 161 with reduced
motion. The comparison checks dimensions and allows at most 0.5% of pixels to differ by over
48 in any RGB channel. Inspect both images at full size before replacing a reference.

The integration runner starts with a private, empty temporary directory. Its setup creates
valid rooms using the rules package before the server starts. The server itself accepts
ordinary game requests only. Tests close their servers, profiles and temporary files.
