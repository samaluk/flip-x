import type { Card } from "@/game/logic/card-types";
import type { MatchSnapshot } from "@/game/logic/view-models";
import { toast } from "@/shared/ui/toast-queue";

import { heldRendering } from "./browser-globals";
import { type Player, PlayerScreen, sessionOf } from "./player-screen";
import { SyncBackend } from "./sync-backend";

export type TableAction =
  | { do: "click"; player: Player; control: string }
  | { do: "serve" | "deliver" | "drop" | "reconnect" | "redeliver"; player: Player }
  | { do: "paint" }
  | { do: "drain" };

toast.dismiss(toast("The first toast mounts its queue"));

const MAX_FRAMES = 200;
const MAX_ROUNDS = 100;

async function finishStartedWork() {
  for (let turn = 0; turn < 5; turn += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

function countCards(snapshot: MatchSnapshot | null) {
  return (snapshot?.players ?? []).reduce(
    (total, player) =>
      total +
      player.modifierCards.length +
      player.numberCards.length +
      (player.bustCard ? 1 : 0) +
      player.heldActionCards.length +
      player.receivedActionCards.length,
    0,
  );
}

export type SentCommand = { player: Player; shownVersion: number; expectedVersion: number };

export class SharedTable {
  readonly sent: SentCommand[] = [];
  readonly ignoredClicks: string[] = [];
  readonly backend = new SyncBackend();
  readonly screens: PlayerScreen[] = [];
  matchId = "";
  openingVersion = 0;

  static async open(players: readonly Player[], drawPile: Card[] | null) {
    const table = new SharedTable();
    const [host = "Ada", ...guests] = players;
    const { matchId } = await table.backend.mutation("matches:createMatch", {
      hostName: host,
      sessionId: sessionOf(host),
    });
    for (const guest of guests) {
      await table.backend.mutation("matches:joinMatch", {
        matchId,
        playerName: guest,
        sessionId: sessionOf(guest),
      });
    }
    if (drawPile) {
      await table.backend.mutation("matches:startMatch", {
        matchId,
        sessionId: sessionOf(host),
        expectedVersion: 0,
        idempotencyKey: "start",
        deterministicStart: { roundSeed: { drawPile } },
      });
    }
    table.matchId = matchId;
    table.openingVersion = drawPile ? 1 : 0;
    for (const player of players) {
      table.screens.push(new PlayerScreen(table.backend, player, matchId));
    }
    await table.perform({ do: "drain" });
    return table;
  }

  screen(player: Player) {
    const screen = this.screens.find((candidate) => candidate.player === player);
    if (!screen) {
      throw new Error(`${player} is not at the table`);
    }
    return screen;
  }

  truthFor(player: Player): Promise<MatchSnapshot> {
    return this.backend.query("matches:getMatchSnapshot", {
      matchId: this.matchId,
      sessionId: sessionOf(player),
    });
  }

  async perform(action: TableAction) {
    switch (action.do) {
      case "click":
        await this.#click(action.player, action.control);
        break;
      case "serve":
        await this.screen(action.player).connection.deliverToServer();
        break;
      case "deliver":
        this.screen(action.player).connection.deliverToClient();
        break;
      case "drop":
        this.screen(action.player).connection.loseSocket();
        break;
      case "reconnect":
        window.dispatchEvent(new Event("online"));
        break;
      case "redeliver":
        await this.screen(action.player).connection.redeliverLastMutation();
        break;
      case "paint":
        await this.#paint();
        break;
      case "drain":
        await this.#drain();
        break;
      default:
        action satisfies never;
    }
    await finishStartedWork();
  }

  get errorMessages() {
    return toast.toasts().map(({ title }) => title);
  }

  get isSettled() {
    return (
      !heldRendering.isWaiting() &&
      this.screens.every(
        ({ connection }) =>
          connection.isOpen && connection.toServer.length === 0 && connection.toClient.length === 0,
      )
    );
  }

  async close() {
    await this.#drain();
    for (const screen of this.screens) {
      await screen.close();
    }
    await this.#paint();
    sessionStorage.clear();
    toast.dismiss();
  }

  async #click(player: Player, control: string) {
    const { connection, shown } = this.screen(player);
    const alreadyQueued = connection.toServer.length;
    const alreadySent = this.sent.length;
    const wasSettled = this.isSettled;
    this.screen(player).clickControl(control);
    await finishStartedWork();
    for (const { expectedVersion } of connection.queuedCommands(alreadyQueued)) {
      this.sent.push({ player, shownVersion: shown?.version ?? -1, expectedVersion });
    }
    if (wasSettled && this.sent.length === alreadySent) {
      this.ignoredClicks.push(`${player}: ${control}`);
    }
  }

  async #paint() {
    for (let frame = 0; heldRendering.isWaiting(); frame += 1) {
      if (frame === MAX_FRAMES) {
        throw new Error("React never stopped rendering");
      }
      heldRendering.runNext();
      await finishStartedWork();
    }
    heldRendering.runAnimationFrames();
  }

  async #drain() {
    await finishStartedWork();
    for (let round = 0; !this.isSettled; round += 1) {
      if (round === MAX_ROUNDS) {
        throw new Error(
          "The table never settled: " +
            JSON.stringify([
              heldRendering.isWaiting(),
              this.screens.map((s) => [
                s.connection.isOpen,
                s.connection.toServer.length,
                s.connection.toClient.length,
                s.shown?.version,
              ]),
            ]),
        );
      }
      window.dispatchEvent(new Event("online"));
      await finishStartedWork();
      for (const { connection } of this.screens) {
        await connection.deliverToServer();
        connection.deliverToClient();
        await finishStartedWork();
      }
      await this.#paint();
    }
  }
}

export async function inspectTable(table: SharedTable) {
  const truth = table.isSettled
    ? await Promise.all(table.screens.map(({ player }) => table.truthFor(player)))
    : null;
  return {
    isSettled: table.isSettled,
    isPaintWaiting: heldRendering.isWaiting(),
    commands: [...table.backend.commands],
    sent: [...table.sent],
    ignoredClicks: [...table.ignoredClicks],
    openingVersion: table.openingVersion,
    version: (await table.truthFor("Ada")).version,
    seats: table.screens.map((screen, seat) => ({
      player: screen.player,
      shownVersion: screen.shown?.version ?? 0,
      shownMatchesServer:
        truth === null || JSON.stringify(screen.shown) === JSON.stringify(truth[seat]),
      drawnCards: screen.drawnCards,
      shownCards: countCards(screen.shown),
      isMatchOver: screen.shown?.status === "completed",
      controls: screen.controls,
      isUpdating: screen.isUpdating,
      isOnline: screen.connection.isOpen,
      toServer: screen.connection.toServer.length,
      toClient: screen.connection.toClient.length,
      canRedeliver: screen.connection.lastMutation !== null,
    })),
  };
}

export type TableView = Awaited<ReturnType<typeof inspectTable>>;
