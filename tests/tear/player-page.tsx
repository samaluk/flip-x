import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import {
  MatchConnectionProvider,
  MatchRequestProvider,
  useMatchRequest,
  useMatchView,
} from "@/game/client/match-connection-provider";
import { withOptimisticTurn } from "@/game/client/optimistic-turn";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import type { MatchRequest } from "@/game/protocol/match-protocol";
import { GamePage } from "@/game/screens/game-page-client";
import { GamePageContent } from "@/game/screens/game-page-content";
import { toast } from "@/shared/ui/toast-queue";
import { withIntlEn } from "@/tests/test-intl";

import { heldRendering } from "./browser-globals";
import type { PlayerAction } from "./table-steps";
import { firstDifference, readPage, type VisibleDifference } from "./visible-page";

const COMMAND_LABEL = /^(Hit|Stay|Draw|Start|Select|Classic|Extended|Big Table)/;
const MAX_FRAMES = 200;

/** One thing the page asked for, with the version it showed at the time and the answer so far. */
export type SentRequest = {
  type: MatchRequest["type"];
  expectedVersion: number;
  shownVersion: number;
  sentAt: number;
  outcome: "pending" | "accepted" | string;
  version: number | null;
};

export type PlayerView = {
  isConnected: boolean;
  isPaintWaiting: boolean;
  /** The match as the page shows it, without the player's own turn shown early. */
  snapshot: MatchSnapshot | null;
  staleRegion: VisibleDifference | null;
  isUpdating: boolean;
  controls: string[];
  sent: SentRequest[];
  messages: string[];
};

toast.dismiss(toast("The first toast mounts its queue"));

/** The real game page of one player, alone in its process. Rendering waits until `paint`. */
export class PlayerPage {
  readonly #page = document.createElement("div");
  readonly #root = createRoot(this.#page);
  readonly #sent: SentRequest[] = [];
  #lastDrawn = { snapshot: "", page: [""] };

  constructor(matchId: string, sessionId: string) {
    const RecordRequests = ({ children }: { children: ReactNode }) => {
      const request = useMatchRequest();
      return (
        <MatchRequestProvider send={(asked) => this.#record(asked, request(asked))}>
          {children}
        </MatchRequestProvider>
      );
    };
    document.body.append(this.#page);
    this.#root.render(
      withIntlEn(
        <MatchConnectionProvider matchId={matchId} sessionId={sessionId}>
          <RecordRequests>
            <GamePage matchId={matchId} sessionId={sessionId} />
          </RecordRequests>
          <PaintedView />
        </MatchConnectionProvider>,
      ),
    );
    this.paint();
  }

  paint() {
    for (let frame = 0; heldRendering.isWaiting(); frame += 1) {
      if (frame === MAX_FRAMES) {
        throw new Error("React never stopped rendering");
      }
      heldRendering.runNext();
    }
    heldRendering.runAnimationFrames();
  }

  perform(action: Exclude<PlayerAction, { do: "open" }>) {
    switch (action.do) {
      case "click":
        this.#controls().get(action.control)?.click();
        return;
      case "paint":
        this.paint();
        return;
      case "return":
        this.#returnTo(action.event);
        return;
      default:
        action satisfies never;
    }
  }

  describePage(): PlayerView {
    const { snapshot, onScreen, isConnected } = this.#shownView();
    const isPaintWaiting = heldRendering.isWaiting();
    return {
      isConnected,
      isPaintWaiting,
      snapshot,
      staleRegion: isPaintWaiting || !onScreen ? null : this.#staleRegion(onScreen),
      isUpdating: this.#page.querySelector("[aria-live=polite] .animate-spin") !== null,
      controls: [...this.#controls().keys()],
      sent: this.#sent.map((request) => ({ ...request })),
      messages: toast.toasts().map(({ title }) => String(title)),
    };
  }

  unmountPage() {
    this.#root.unmount();
    this.paint();
    this.#page.remove();
    toast.dismiss();
  }

  #record<Reply extends Promise<unknown>>(request: MatchRequest, reply: Reply) {
    const sent: SentRequest = {
      type: request.type,
      expectedVersion: "expectedVersion" in request ? request.expectedVersion : -1,
      shownVersion: this.#shownView().snapshot?.version ?? -1,
      sentAt: Date.now(),
      outcome: "pending",
      version: null,
    };
    this.#sent.push(sent);
    void reply.then((answer) => Object.assign(sent, outcomeOf(answer)));
    return reply;
  }

  #shownView(): ShownView {
    const shown = this.#page.querySelector("[data-shown]")?.getAttribute("data-shown");
    return JSON.parse(shown ?? '{"snapshot":null,"onScreen":null,"isConnected":false}');
  }

  /** Compares the live page with one drawn from scratch, which can't hold on to anything old. */
  #staleRegion(snapshot: MatchSnapshot) {
    const drawn = JSON.stringify(snapshot);
    if (this.#lastDrawn.snapshot !== drawn) {
      this.#lastDrawn = { snapshot: drawn, page: drawFromScratch(snapshot) };
    }
    return firstDifference(readPage(this.#page), this.#lastDrawn.page);
  }

  #returnTo(event: "online" | "visibilitychange") {
    const target = event === "online" ? window : document;
    target.dispatchEvent(new window.Event(event));
  }

  #controls() {
    const controls = new Map<string, HTMLElement>();
    const selector = "button:enabled, [data-slot='player-lane'][role]";
    for (const element of this.#page.querySelectorAll<HTMLElement>(selector)) {
      const label = element.getAttribute("aria-label") ?? element.textContent ?? "";
      if (COMMAND_LABEL.test(label) && !controls.has(label)) {
        controls.set(label, element);
      }
    }
    return controls;
  }
}

function outcomeOf(answer: unknown) {
  const { success, failure } = answer as {
    success?: { version: number };
    failure?: { _tag: string };
  };
  return success
    ? { outcome: "accepted", version: success.version }
    : { outcome: failure?._tag ?? "unknown" };
}

/** What React has painted: the match as it arrived, and with the player's own turn shown early. */
type ShownView = {
  snapshot: MatchSnapshot | null;
  onScreen: MatchSnapshot | null;
  isConnected: boolean;
};

function PaintedView() {
  const view = useMatchView();
  const shown: ShownView = {
    snapshot: view.snapshot ?? null,
    onScreen: withOptimisticTurn(view),
    isConnected: view.isConnected,
  };
  return <data data-shown={JSON.stringify(shown)} />;
}

function drawFromScratch(snapshot: MatchSnapshot) {
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(
    withIntlEn(
      <MatchRequestProvider send={() => new Promise(() => {})}>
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
        />
      </MatchRequestProvider>,
    ),
  );
  return readPage(page);
}
