# Repository layout (vertical slices)

This app follows a domain-first layout inspired by [The Vertical Codebase](https://tkdodo.eu/blog/the-vertical-codebase).

## `game/` — flip-x product vertical

- `game/engine/rules/` — Blood source for the match, multiplayer and browser. `room.blood` applies commands and checks permissions. `snapshot.blood` builds a viewer's table. `delivery.blood` handles retries, code reservations, presence and rate limits.
- `game/engine/_generated/wasm.ts` — The module shared by the Worker and browser ([ADR 1](adr/0001-blood-game-engine.md)). The rule tests also use the low-level bindings in `game/engine/engine.ts`.
- `game/logic/` — Shared types, Effect codecs and the synchronous WebAssembly bridge.
- `game/application/` — Typed bindings for match requests and delivery, plus analytics.
- `game/protocol/` — The messages between a player and a match, as Effect schemas.
- `game/client/` — Socket, timer, HTTP and schema adapters. `connection.blood` decides when to connect, how to retry and which frames to send.
- `game/engine/rules/graphics.blood` — Card artwork made with blood-web SVG helpers. `card_view.blood` builds the faces, backs, frames and labels.
- `game/ui/` — The React adapter, translation dictionary and visual fixtures.
- `game/screens/` and `game/hooks/` — Bind Blood views to the current route, session, clipboard, local preferences and match connection.

### How a screen reaches the browser

`setup.blood` handles lobby events and chooses the submission. `browser.blood` derives the viewer's controls from the snapshot and turns interactions into requests. A change of seats can change permissions without changing the version, so use the current snapshot even when the version stays the same.

The `*_view.blood` files build trees of elements defined in `elements.blood`. Each element has a tag, a body, string properties and children. Blood supplies the layout, classes, keys, accessible labels, control states and names of events. The data stays local to the browser. WebSocket messages still carry match data.

- `txt` makes a literal text node. Use it for names and other untrusted text. `msg` names a translated message. See [the i18n workflow](i18n-check.md) for the dictionary and generated next-intl calls.
- `game/ui/view.tsx` decodes the tree, checks tag and property names and creates React elements. React escapes text and reconciles keyed elements so edits preserve focus. There is no HTML parser in this path.
- `match_page` composes the lobby, table, hands and results in one tree. The browser supplies the previous players during the deal animation. Blood compares cards by owner and key, including separate keys for identical action cards.
- `web_view.blood` converts blood-web views to that tree. The [pinned DOM runtime](https://github.com/anomalyco/blood-web/blob/49f7dca595840836a4edbdd2894113de9f5e3cd0/js/blood-dom.js) calls Wasm exports such as `bw_open`, `bw_mount` and `bw_event`. Direct mounting needs a browser entry point that owns view state and handles those events. The shared engine exports `flipx_engine` for synchronous JSON requests.
- The host owns browser APIs and React lifecycle state. Blood decides the visible effect of a pending command, stale lobby lookup or change of round. The app shell under `app/` supplies Next.js routing, metadata, locale providers and error boundaries.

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
