# Security policy

Report vulnerabilities privately through
[GitHub Security Advisories](https://github.com/samaluk/flip-x/security/advisories/new).
Security fixes land on `master`.

## Anonymous seats

Flip-X is for casual private tables. Anyone with a room code can view the table.
Anyone with the browser's session token can act as that player. The browser stores
the token in local storage and sends it in `X-Flip-Session` or the initial WebSocket
subscription. Keep request headers and socket messages out of logs.

Room files and database rows contain session digests, player names and private
deck state. Keep storage, credentials and backups private. The server defaults
to loopback outside the container. Serve only its explicit routes behind HTTPS
for a public installation. Never expose the checkout or room directory as static
files. See the [host decision](docs/adr/0003-native-blood.md) for rollout constraints.
