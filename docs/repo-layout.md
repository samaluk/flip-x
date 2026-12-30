# Repository map

The [Blood workspace](../blood/workspace.blood) shares one [package lock](../blood/package.lock).
Only the server and integration checks have network access.

| Location | Responsibility |
| --- | --- |
| [domain](../blood/domain/) | Pure rules, room decisions, permissions, public snapshots, scoring and replay |
| [server](../blood/server/) | HTTP, WebSockets, presence, limits and file or Turso persistence |
| [browser](../blood/browser/) | The blood-web island, typed commands, views and vector card artwork |
| [web](../blood/web/) | HTML, CSS, local fonts and icons |
| [_generated](../blood/_generated/) | The pinned blood-web DOM runtime and its license |
| [messages](../blood/messages/) and [catalog](../blood/catalog/) | English and Spanish PO files and their Blood compiler |
| [checks](../blood/checks/) | Transport tests, Chromium driver, fixtures and visual comparisons |
| [toolchain](../blood/toolchain/) | Blood compiler and WASI SDK versions and checksums |
| [flipx](../blood/flipx) and [scripts](../blood/scripts/) | Local build and verification commands |

[Room.decide](../blood/domain/room.blood) receives the session, submission, time
and shuffle seed. The server provides a file-backed or Turso-backed [Storage](../blood/server/storage.blood)
service. Tests can replace it to exercise storage failures. The browser issues typed
blood-web commands for effects. See [the protocol](../blood/README.md) for the
wire formats and [ADR 3](adr/0003-native-blood.md) for ownership and rollout.
