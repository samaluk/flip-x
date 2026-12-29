# Security policy

Report security issues through [GitHub Security Advisories](https://github.com/samaluk/flip-x/security/advisories/new).

Players have anonymous browser sessions. Anyone with a session ID can act as its owner.
This model is for casual private tables. A room code lets a visitor see the table.
Credentials travel in the session header or initial WebSocket subscription. Never log them.
Durable room data contains session digests, player names and private deck state.

The server binds to loopback. Keep the room directory private, serve only the explicit
asset routes and use an HTTPS proxy for any public installation. See the
[host decision](docs/adr/0003-native-blood.md) for deployment constraints.
