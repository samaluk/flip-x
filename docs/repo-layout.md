# Repository map

| Location | Responsibility |
| --- | --- |
| [game/engine/rules](../game/engine/rules) | Cards, scoring, turn order, room decisions, seat permissions, public snapshots and history |
| [server](../server) | Native HTTP and WebSocket transport, room ownership, rate limits, presence and durable storage |
| [browser](../browser) | Island lifecycle, client state, host commands, screens and vector card artwork |
| [web](../web) | HTML shell, CSS, local fonts, icons and the stock blood-web runtime |
| [messages](../messages) and [catalog](../catalog) | English and Spanish PO files and their native compiler |
| [checks](../checks) | Native transport checks, Chromium driver and deterministic fixtures |
| [toolchain](../toolchain) | Locked Blood and WASI SDK versions |
| [flipx](../flipx) and [scripts](../scripts) | Local build and verification commands |

The [workspace](../workspace.blood) shares one lockfile. Only the server and checks need
network access. The domain and browser declare no system capabilities. The client returns
typed blood-web commands for effects. Server storage uses a Blood service with a file-backed
layer in production and replaceable storage in tests.
