# flip-x

A shared card table for two to twenty players. Hit to draw another card or stay
to bank your hand. A duplicate number can cost you the round. Win by finishing
a round in the lead with at least 200 points. If the leaders tie, everyone plays
another round. The host can change the target and deck size.

This is an unofficial fan-made game with no affiliation to a card-game publisher.

## Run locally

Install [mise](https://mise.jdx.dev) and review [the dependencies](mise.toml).
On Debian or Ubuntu, bootstrap installs the build and test packages.
On other platforms, install Git, Clang 16 or newer and LLD.
The first run fetches the locked Blood compiler, WASI SDK and packages.

```sh
mise trust
mise bootstrap --only packages,tools
./blood/flipx dev
```

Open [the local table](http://127.0.0.1:4317). Enter a name, pick a color and
create a game. Join with the four-character code from a second browser profile.
The host can now start the game. Reopen the game URL in the same profile to
return to your seat. Tabs in one profile share an identity.

The server listens on IPv4 loopback. `PORT=0` picks a free port. One process
owns the room files in `blood/.rooms/`. Set `FLIPX_DATA` to an absolute path
to use a different private directory. For a release build, run `./blood/flipx build`
and then `./blood/flipx serve` from this checkout.

## Storage and network settings

With `TURSO_DATABASE_URL` unset, the server uses the existing room files.
Set it to a `libsql://` or `https://` database URL and supply `TURSO_AUTH_TOKEN`
to use Turso. Only loopback allows HTTP or an absent token. The server creates
the `rooms` table at startup and fails startup if the database is unavailable.
Switching backends does not transfer existing rooms. Keep the old store and
origin available until those games finish.

`HOST` sets the IPv4 listener. `PUBLIC_ORIGIN` sets the exact HTTP or HTTPS
origin for requests and invitations, without a trailing slash. The flags
`--bind` and `--public-origin` override those variables. For example, on a
trusted LAN where the server has address 192.168.1.20, run

```sh
./blood/flipx dev --bind 192.168.1.20 --public-origin http://192.168.1.20:4317
```

Plain HTTP exposes seat tokens to network observers. Use HTTPS for public
play. Preserve Host and WebSocket upgrades at the proxy. Forwarded headers
cannot override the configured origin. The server checks any supplied Origin
against it and normalizes default ports. `GET /healthz` accepts a probe Host
and returns `ok` without accessing room data.

## Cloud Run

The [Dockerfile](Dockerfile) builds a Linux amd64 release and runs it as UID
65532. The image listens on `0.0.0.0:$PORT` (default 8080). Its local files
are ephemeral. Turso can persist rooms across restarts. Keep backups.

**Do not use the [Turso client](https://github.com/samaluk/blood-libsql#save-a-versioned-snapshot) in production.**
[Blood TLS](https://github.com/anomalyco/blood/blob/v0.0.28/pkg/tls/README.md)
is unaudited pre-alpha. Cloud Run terminates incoming HTTPS separately from
the server's outbound connection to Turso.

We kept `tls.Unaudited` after [testing Blood 0.0.28's static AWS-LC backend](https://github.com/samaluk/flip-x/issues/1421).
In local HTTPS tests, both clients rejected untrusted issuers and hostname
mismatches, timed out after five seconds and restored both seats after a
restart. Switching to AWS-LC would still leave Blood TLS in the request path,
require native FFI and add 2.15 MiB to the Linux amd64 server binary.

From a clean checkout, set the project, region and database URL below.
Enable Cloud Run and Cloud Build, create Secret Manager secret
`flip-x-turso-token` with the database token in version 1 and grant the
runtime service account access to that secret. The example uses Cloud Run's
deterministic service URL and allows public access.

```sh
PROJECT_ID=your-project-id
REGION=us-central1
TURSO_DATABASE_URL=libsql://your-database.turso.io
NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
PUBLIC_ORIGIN="https://flip-x-${NUMBER}.${REGION}.run.app"

gcloud run deploy flip-x --project="$PROJECT_ID" --region="$REGION" \
  --source=. --allow-unauthenticated --port=8080 --timeout=3600 \
  --min-instances=0 --max-instances=1 \
  --set-env-vars="PUBLIC_ORIGIN=$PUBLIC_ORIGIN,TURSO_DATABASE_URL=$TURSO_DATABASE_URL" \
  --set-secrets=TURSO_AUTH_TOKEN=flip-x-turso-token:1 \
  --startup-probe='httpGet.path=/healthz,httpGet.port=8080,periodSeconds=5,timeoutSeconds=2,failureThreshold=12' \
  --liveness-probe='httpGet.path=/healthz,httpGet.port=8080,periodSeconds=30,timeoutSeconds=5,failureThreshold=3'
```

Open the configured origin. Other hostnames, including alternate service
URLs, will be rejected. Use one active revision and avoid traffic splitting.
Cloud Run can briefly overlap instances during a rollout. Conditional writes
protect stored rooms, but presence, watches and rate limits are process-local.
Drain active games before rollout. WebSocket clients must reconnect after
the request timeout. Open connections and ongoing watches keep an instance
active.

## Verify

```sh
./blood/flipx verify
```

This runs the native tests, deterministic replays, multiplayer and restart checks,
a bilingual browser match and visual comparisons. It uses isolated local data.
Install Chromium or Chrome and set `CHROMIUM` to the executable if needed.
See [verification](docs/testing.md) for individual commands.

## Architecture

The native HTTP and WebSocket server and the blood-web browser client import
the same [Blood domain](blood/domain/). The server stores each private room
and sends each seat its own view. The browser follows play over conditional
HTTP requests. The only JavaScript is the unmodified upstream DOM runtime.

The repository has no automatic deployment. The native server uses a new storage
format. See [host and rollout](docs/adr/0003-native-blood.md) before moving any
existing games.

[Rules](docs/game-rules.md) · [Repository map](docs/repo-layout.md) ·
[Protocol](blood/README.md) · [Contributing](CONTRIBUTING.md) ·
[Security](SECURITY.md) · [MIT license](LICENSE)
