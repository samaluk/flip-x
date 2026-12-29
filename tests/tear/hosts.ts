import { builtins } from "@anomaly/tear/host/builtins";
import { js } from "@anomaly/tear/host/js";
import { cloudflare } from "@anomaly/tear-cloudflare";

import { durableObjects } from "../../scripts/match-worker.mjs";
import { snapshotFor } from "@/game/application/match-room";
import type { MatchState } from "@/game/logic/match-state";

import type { PlayerPage, PlayerView } from "./player-page";
import { type PlayerAction, sessionOf } from "./table-steps";

export type PlayerApp = {
  open: (matchId: string, sessionId: string) => PlayerPage;
  page: PlayerPage | null;
};

/** A player's browser: the shipped page and socket client in a process of their own. */
export const playerHost = () =>
  js<PlayerApp, PlayerAction, PlayerView | null>({
    keepModules: true,
    env: ({ urls }) => ({ NEXT_PUBLIC_MATCH_SERVER_URL: urls["worker"] }),
    start: async () => ({ open: (await import("./open-player")).openPlayer, page: null }),
    act: (app, action, { node }) => {
      if (action.do === "open") {
        app.page = app.open(action.matchId, sessionOf(node));
      } else {
        app.page?.perform(action);
      }
      return null;
    },
    observe: (app) => app.page?.describePage() ?? null,
    stop: (app) => app.page?.unmountPage(),
  });

export type StoredReply = { sessionId: string; id: string; version: number; expiresAt: number };

/** The stored match, and what each seated player should see of it once they are all connected. */
export type RoomView = {
  version: number;
  status: MatchState["status"];
  replies: StoredReply[];
  isAsleep: boolean;
  truth: Record<string, unknown>;
} | null;

/** The shipped Worker and its Durable Objects. `planted-worker` only differs in a planted trial. */
export const workerHost = () =>
  cloudflare({
    bindings: Object.entries(durableObjects).map(([name, className]) => ({ name, className })),
    main: new URL("./planted-worker.ts", import.meta.url),
    runtime: builtins(),
    env: ({ urls, bug }) => ({
      ALLOW_STACKED_DECKS: "true",
      PLANTED_BUG: bug ?? "",
      ANALYTICS_URL: urls["analytics"] ?? "",
    }),
    observe: (node, cf): RoomView => {
      if (!node.startsWith("do:MatchRoom/")) {
        return null;
      }
      const room = cf.storageFile(node).get("room") as
        | { match: MatchState; replies: StoredReply[] }
        | undefined;
      if (!room) {
        return null;
      }
      const { match, replies } = room;
      const everyone = new Set(match.players.map(({ sessionId }) => sessionId));
      return {
        version: match.version,
        status: match.status,
        replies,
        isAsleep: cf.asleep(node),
        truth: Object.fromEntries(
          match.players.map(({ sessionId }) => [
            sessionId,
            JSON.parse(JSON.stringify(snapshotFor(match, sessionId, everyone))),
          ]),
        ),
      };
    },
  });
