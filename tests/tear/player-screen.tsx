import { QueryResult } from "@confect/react";
import { SessionProvider } from "convex-helpers/react/sessions";
import type { SessionId } from "convex-helpers/server/sessions";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import refs from "@/confect/_generated/refs";
import { matchIdFromConfectWire } from "@/confect/lib/convex-id-bridge";
import type { MatchSnapshot } from "@/game/logic/view-models";
import { GamePageClient } from "@/game/screens/game-page-client";
import { GamePageContent } from "@/game/screens/game-page-content";
import { useSessionConfectQuery } from "@/shared/lib/confect-hooks";
import { withIntlEn } from "@/tests/test-intl";

import { Connection, type SyncBackend } from "./sync-backend";
import { firstDifference, readPage } from "./visible-page";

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
  readonly page = document.createElement("div");
  readonly #root = createRoot(this.page);
  #lastDrawn = { snapshot: "", page: [""] };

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
    document.body.append(this.page);
    this.#root.render(
      this.#asPlayer(
        <>
          <GamePageClient matchId={matchId} />
          <ShownSnapshot matchId={matchId} />
        </>,
      ),
    );
  }

  /** Compares the live page with one drawn from scratch, which can't hold on to anything old. */
  get staleRegion() {
    const { shown } = this;
    return shown && firstDifference(readPage(this.page), this.#drawFromScratch(shown));
  }

  get shown(): MatchSnapshot | null {
    const shown = this.page.querySelector("[data-shown]")?.getAttribute("data-shown");
    return JSON.parse(shown ?? "null") as MatchSnapshot | null;
  }

  get isUpdating() {
    return this.page.querySelector("[aria-live=polite] .animate-spin") !== null;
  }

  get controls() {
    return [...this.#controlElements().keys()];
  }

  clickControl(control: string) {
    this.#controlElements().get(control)?.click();
  }

  async close() {
    this.#root.unmount();
    this.page.remove();
    await this.#client.close();
  }

  #asPlayer(page: ReactNode) {
    return withIntlEn(
      <ConvexProvider client={this.#client}>
        <SessionProvider
          storageKey={`session-${this.player}`}
          idGenerator={() => sessionOf(this.player) as SessionId}
        >
          {page}
        </SessionProvider>
      </ConvexProvider>,
    );
  }

  #drawFromScratch(snapshot: MatchSnapshot) {
    const drawn = JSON.stringify(snapshot);
    if (this.#lastDrawn.snapshot === drawn) {
      return this.#lastDrawn.page;
    }
    const page = document.createElement("div");
    page.innerHTML = renderToStaticMarkup(
      this.#asPlayer(
        <GamePageContent
          matchId={snapshot.matchId}
          snapshot={snapshot}
          playerName=""
          selectedColorId="cyan"
          usedColorIds={[]}
          isJoining={false}
          joinFormAction={() => {}}
          onPlayerNameChange={() => {}}
          onColorChange={() => {}}
          onCopyInvite={() => {}}
        />,
      ),
    );
    this.#lastDrawn = { snapshot: drawn, page: readPage(page) };
    return this.#lastDrawn.page;
  }

  #controlElements() {
    const controls = new Map<string, HTMLElement>();
    const selector = "button:enabled, [data-slot='player-lane'][role]";
    for (const element of this.page.querySelectorAll<HTMLElement>(selector)) {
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
