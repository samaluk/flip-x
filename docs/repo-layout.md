# Repository layout (vertical slices)

This app follows a domain-first layout inspired by [The Vertical Codebase](https://tkdodo.eu/blog/the-vertical-codebase).

## `game/` — flip-x product vertical

- `game/engine/` — The game rules. `rules/` is Blood source, `_generated/wasm.ts` is the compiled module, and `engine.ts` is its typed interface ([ADR 1](adr/0001-blood-game-engine.md)).
- `game/logic/` — Types, settings, event codecs and view models shared by the UI and backend.
- `game/application/` — What a request does to a match (`match-room.ts`) and what to report about it (`match-analytics.ts`). No server, storage or clock.
- `game/protocol/` — The messages between a player and a match, as Effect schemas.
- `game/client/` — The browser's connection to a match, and the React providers around it.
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
- `match-room.ts` — One object per match. Loads, decides with `game/application/match-room.ts`, saves, then shows every player their own view. Also presence.
- `lobby-code.ts` — One object per four-letter code, so two matches can't share one.
- `session-limits.ts` — One object per browser session, for rate limits.
- `analytics.ts` — Reports to PostHog after the fact.

## How a command travels

1. `useMatchCommand` allows one command at a time. `MatchConnection` gives it an id and sends it, again after every reconnect until it is answered.
2. The room loads the match and the replies it remembers. A known id gets its old reply.
3. `performRequest` checks the player, the version and the rules, and returns the next match or an `AppError`.
4. The room saves the match with the new reply, sends every player their table, then answers.

## `scripts/convex-import/` — Leaving Convex

Copies matches from a Convex export. Delete it once nobody needs [the cutover](convex-cutover.md).

## Future: monorepo (optional)

If the app grows, `game/` and `shared/` are natural candidates to extract into pnpm workspace packages (e.g. `@flip-x/game`, `@flip-x/ui`) with Turborepo task graphs and `package.json` `exports` for explicit public APIs.
