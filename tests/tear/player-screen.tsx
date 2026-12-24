import { QueryResult } from "@confect/react";
import { SessionProvider } from "convex-helpers/react/sessions";
import type { SessionId } from "convex-helpers/server/sessions";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { createRoot } from "react-dom/client";

import refs from "@/confect/_generated/refs";
import { matchIdFromConfectWire } from "@/confect/lib/convex-id-bridge";
import type { MatchSnapshot } from "@/game/logic/view-models";
import { GamePageClient } from "@/game/screens/game-page-client";
import { useSessionConfectQuery } from "@/shared/lib/confect-hooks";
import { withIntlEn } from "@/tests/test-intl";

import { Connection, type SyncBackend } from "./sync-backend";

export type Player = "Ada" | "Sam" | "Kim";

const COMMAND_LABEL = /^(Hit|Stay|Draw|Start|Select|Classic|Extended|Big Table)/;

function ShownSnapshot({ matchId }: { matchId: string }) {
  const result = useSessionConfectQuery(refs.public.matches.getMatchSnapshot, {
    matchId: matchIdFromConfectWire(matchId),
  });
  const shown = QueryResult.isSuccess(result) ? result.value : null;
  return <data data-shown={JSON.stringify(shown)} />;
}

export class PlayerScreen {
  readonly connection: Connection;
  readonly #client: ConvexReactClient;
  readonly #container = document.createElement("div");
  readonly #root = createRoot(this.#container);

  constructor(
    backend: SyncBackend,
    readonly player: Player,
    matchId: string,
  ) {
    this.connection = new Connection(backend, player);
    this.#client = new ConvexReactClient("https://table.invalid", {
      webSocketConstructor: this.connection.webSocketConstructor as unknown as typeof WebSocket,
      unsavedChangesWarning: false,
      logger: false,
    });
    document.body.append(this.#container);
    this.#root.render(
      withIntlEn(
        <ConvexProvider client={this.#client}>
          <SessionProvider
            storageKey={`session-${player}`}
            idGenerator={() => sessionOf(player) as SessionId}
          >
            <GamePageClient matchId={matchId} />
            <ShownSnapshot matchId={matchId} />
          </SessionProvider>
        </ConvexProvider>,
      ),
    );
  }

  get shown(): MatchSnapshot | null {
    const shown = this.#container.querySelector("[data-shown]")?.getAttribute("data-shown");
    return JSON.parse(shown ?? "null") as MatchSnapshot | null;
  }

  get isUpdating() {
    return this.#container.querySelector("[aria-live=polite] .animate-spin") !== null;
  }

  get drawnCards() {
    return this.#container.querySelectorAll(".flip-x-card-shell").length;
  }

  get controls() {
    return [...this.#controlElements().keys()];
  }

  clickControl(control: string) {
    this.#controlElements().get(control)?.click();
  }

  async close() {
    this.#root.unmount();
    this.#container.remove();
    await this.#client.close();
  }

  #controlElements() {
    const controls = new Map<string, HTMLElement>();
    const selector = "button:enabled, [data-slot='player-lane'][role]";
    for (const element of this.#container.querySelectorAll<HTMLElement>(selector)) {
      const label = element.getAttribute("aria-label") ?? element.textContent ?? "";
      if (COMMAND_LABEL.test(label) && !controls.has(label)) {
        controls.set(label, element);
      }
    }
    return controls;
  }
}

export function sessionOf(player: Player) {
  return `session-${player}`;
}
