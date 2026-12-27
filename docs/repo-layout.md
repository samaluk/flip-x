# Repository layout (vertical slices)

This app follows a domain-first layout inspired by [The Vertical Codebase](https://tkdodo.eu/blog/the-vertical-codebase).

## `game/` — flip-x product vertical

- `game/engine/rules/` — Blood source for the match, multiplayer and browser. `room.blood` applies commands and checks permissions. `snapshot.blood` builds a viewer's table. `delivery.blood` handles retries, code reservations, presence and rate limits.
- `game/engine/_generated/wasm.ts` — The module shared by the Worker and browser ([ADR 1](adr/0001-blood-game-engine.md)). The rule tests also use the low-level bindings in `game/engine/engine.ts`.
- `game/logic/` — Shared types, Effect codecs and the synchronous WebAssembly bridge.
- `game/application/` — Typed bindings for match requests and delivery, plus analytics.
- `game/protocol/` — The messages between a player and a match, as Effect schemas.
- `game/client/` — Browser bindings for the socket, timers and Blood rendering plans. `connection.blood` owns the queue and reconnects. `setup.blood`, `browser.blood`, `hand_view.blood` and `scoreboard.blood` select the controls, cards, badges and score rows.
- `game/cards/` — Card rendering (frames, palettes, per-type content).
- `game/ui/` — Composed game UI (table lanes, turn controls, `FlipXCard`, colocated VRT assets).
- `game/screens/` — Flow-level screens (match setup, join, lobby code, game page shell, table orchestration).
- `game/hooks/` — Game-specific hooks (e.g. sending one command at a time).

## `shared/` — Cross-cutting app shell

- `shared/ui/` — Design-system primitives (shadcn-style components).
- `shared/i18n/` — Locale routing and next-intl request config.
- `shared/providers/` — App-wide providers (e.g. analytics).
- `shared/lib/` — Small shared helpers (`cn`, the session id, error translation).

Routes under `app/[locale]/` stay thin and compose from `game/` and `shared/`.

## `worker/` — Backend

A Cloudflare Worker with three Durable Object classes, all with SQLite storage:

- `index.ts` — Routes: create a match, find a lobby, send one request, open a socket, import a match.
- `match-room.ts` — One object per match. Loads the room, calls Blood synchronously, saves the room and delivers each viewer's snapshot.
- `lobby-code.ts` — One object per four-letter code, so two matches can't share one.
- `session-limits.ts` — One object per browser session, for rate limits.
- `analytics.ts` — Reports to PostHog after the fact.

## How a command travels

1. Blood turns a gesture into a request unless the table already has a command in flight. The browser supplies a random id. The queue keeps that id through reconnects.
2. The room loads the match and its recent replies. Blood returns the stored version for a repeated session and request id.
3. For a new command, Blood checks permissions and version, then returns an error or the new match and replies.
4. The room writes both in one storage operation. It sends each viewer their table before replying. In the snapshot, a null permission means allowed and a rejection tag explains a blocked action. The browser also accepts older snapshots without permissions.

## `scripts/convex-import/` — Leaving Convex

Copies matches from a Convex export. Delete it once nobody needs [the cutover](convex-cutover.md).

## Future: monorepo (optional)

If the app grows, `game/` and `shared/` are natural candidates to extract into pnpm workspace packages (e.g. `@flip-x/game`, `@flip-x/ui`) with Turborepo task graphs and `package.json` `exports` for explicit public APIs.
