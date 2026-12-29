# flip-x

A shared card table for two to twenty players. Hit to draw another card or stay
to bank your hand. A duplicate number can cost you the round. Win by finishing
a round in the lead with at least 200 points. If the leaders tie, everyone plays
another round. The host can change the target and deck size.

This is an unofficial fan-made game with no affiliation to a card-game publisher.

## Run locally

Install [mise](https://mise.jdx.dev), Git, Clang 16 or newer and LLD. On Linux
without system Clang, `mise install conda:clang@23.1.7 conda:lld@23.1.7` also works.
The first run fetches the locked Blood compiler, WASI SDK and packages.

```sh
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
