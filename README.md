# flip-x

A shared table for two to twenty players. Draw cards, assign actions, bank your hand and race
to 200 points. The host can also choose a larger deck or a different target. This is an
unofficial fan-made game with no affiliation to a card-game publisher.

## Run locally

Install [mise](https://mise.jdx.dev), Git, Clang 16 or newer and LLD. On Linux with no system
Clang, `mise install conda:clang@23.1.7 conda:lld@23.1.7` also works. The project fetches a
locked Blood compiler and WASI SDK into an isolated cache on first use.

```sh
./flipx dev
```

Open [the local table](http://127.0.0.1:4317). Enter a name, pick a color and create a game.
Use a different browser profile to join with the four-character code. The host can start after
the second seat joins. Reopen the game URL in the same profile to return to your seat.

`./flipx build` produces a native server and a browser module under `dist/`.
`./flipx serve` starts a built copy from this directory. It also needs the files in `web/`.
The server binds only to IPv4 loopback. `PORT=0` picks an available port. `FLIPX_DATA`
selects a private room directory, defaulting to `.rooms/`. A single process owns that directory.

## Verify

```sh
./flipx check
./flipx test
./flipx e2e
./flipx visual
./flipx verify
```

The last command runs all checks sequentially. Browser checks need a local Chromium, Chrome
or chrome-headless-shell executable. Set `CHROMIUM` if it is outside PATH. They start isolated
loopback servers, use temporary profiles and never call a deployed service.

The English and Spanish catalogs live in [messages](messages). Run `./flipx messages` to
regenerate the typed locale functions after editing them.

## Architecture

The native server and the blood-web client import the [Blood rules](game/engine/rules).
The server persists private room state and sends a different public snapshot to each seat.
HTTP and WebSocket commands use the same permission and receipt checks. The browser uses
conditional HTTP watches with the stock blood-web runtime. All application code is Blood.
The one JavaScript file is the unmodified upstream browser runtime, verified by digest.

- [Game rules](docs/game-rules.md)
- [Repository map](docs/repo-layout.md)
- [Verification](docs/testing.md)
- [Host decision and rollout](docs/adr/0003-native-blood.md)
- [Security](SECURITY.md)
