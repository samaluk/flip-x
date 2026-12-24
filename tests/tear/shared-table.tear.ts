import { choice, g, generated, host, test, type Choice } from "@anomaly/tear/mbt";

import { type CardFace, stackedDeck } from "@/tests/builders/cards";

import { checkPages, checkTable, type ShownVersions, shownVersions } from "./invariants";
import { inspectTable, type Player, SharedTable, type TableAction, type TableView } from "./table";

export type Action =
  | { do: "gather"; players: Player[] }
  | { do: "deal"; players: Player[]; cards: CardFace[] }
  | TableAction;
type App = { table: Awaited<ReturnType<typeof SharedTable.open>> | null };
type Snapshot = TableView | null;

const FILLER = [4, 5, 6, 7, 8, 9, 10, 11, 12, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const table = host<App, Action, null, Snapshot>({
  clock: "virtual",
  open: () => ({ table: null }),
  async act(app, action) {
    if (action.do === "deal") {
      app.table = await SharedTable.open(
        action.players,
        stackedDeck([...action.players.map((_, seat) => seat + 1), ...action.cards, ...FILLER]),
      );
    } else if (action.do === "gather") {
      app.table = await SharedTable.open(action.players, null);
    } else {
      await app.table?.perform(action);
    }
    return null;
  },
  observe: (app) => (app.table ? inspectTable(app.table) : null),
  close: (app) => app.table?.close(),
});

const lobby = (players: Player[]) =>
  g.object({ do: "gather" as const, players: g.constant(players) });

const dealt = (players: Player[]) =>
  g.object({
    do: "deal" as const,
    players: g.constant(players),
    cards: g.array(g.element<CardFace>(["flip_three", "freeze", 3, "second_chance"]), {
      minLen: 0,
      maxLen: 8,
    }),
  });

function clicks(now: TableView) {
  return now.seats
    .filter(({ controls }) => controls.length > 0)
    .map(({ player, controls }) =>
      generated(
        `${player} clicks`,
        g.object({ do: "click" as const, player, control: g.element(controls) }),
        6,
      ),
    );
}

type Seat = TableView["seats"][number];

const offer = (isPossible: boolean, action: Action, weight: number) =>
  isPossible ? [choice<Action>(action, weight)] : [];

function networkChoices({ player, toServer, toClient, isOnline, canRedeliver }: Seat) {
  return [
    ...offer(toServer > 0, { do: "serve", player }, 4),
    ...offer(toClient > 0, { do: "deliver", player }, 4),
    ...offer(isOnline, { do: "drop", player }, 1),
    ...offer(!isOnline, { do: "reconnect", player }, 2),
    ...offer(canRedeliver, { do: "redeliver", player }, 1),
  ];
}

function interleavings(now: TableView): Choice<Action>[] {
  return [
    choice<Action>({ do: "drain" }),
    ...offer(now.isPaintWaiting, { do: "paint" }, 4),
    ...now.seats.flatMap(networkChoices),
    ...clicks(now),
  ];
}

function labelsFor({ seats, commands }: TableView) {
  const labels = {
    disconnected: seats.some(({ isOnline }) => !isOnline),
    "command-redelivered": commands.some(({ redelivered }) => redelivered),
    "opponent-first": commands.some((sent) => sent.outcome !== "accepted" && !sent.redelivered),
  };
  return Object.entries(labels).flatMap(([label, isSeen]) => (isSeen ? [label] : []));
}

function checkEverything(view: TableView, before: ShownVersions) {
  checkTable(view, before);
  checkPages(view);
}

function tableTest({
  opening,
  choices,
  checks = checkEverything,
  ...declaration
}: {
  id: string;
  description: string;
  opening: Choice<Action>;
  maxSteps: number;
  cover?: Record<string, number>;
  checks?: (view: TableView, before: ShownVersions) => void;
  choices: (now: TableView) => Choice<Action>[];
}) {
  return test<Action, ShownVersions, { table: typeof table }>({
    ...declaration,
    hosts: { table },
    state: () => ({}),
    choices: ({ snapshots }) => (snapshots.table ? choices(snapshots.table) : [opening]),
    act(w, action) {
      Object.assign(w.state, shownVersions(w.snapshots.table));
      w.hosts.table.send(action);
    },
    check(w) {
      if (w.snapshots.table) {
        checks(w.snapshots.table, w.state);
        labelsFor(w.snapshots.table).forEach((label) => w.collect(label));
      }
    },
  });
}

export const interleavedTable = tableTest({
  id: "interleaved-table",
  description: "every delivery, render, disconnect and repeated command is a separate choice",
  opening: generated("deal", dealt(["Ada", "Sam"])),
  maxSteps: 40,
  cover: { disconnected: 0, "command-redelivered": 0, "opponent-first": 0 },
  choices: interleavings,
});

const settledClicks = (now: TableView) =>
  now.isSettled ? clicks(now) : [choice<Action>({ do: "drain" })];

export const settledTable = tableTest({
  id: "settled-table",
  description: "each click settles before the next, so only stale screens can go wrong",
  opening: generated("deal", dealt(["Ada", "Sam", "Kim"])),
  maxSteps: 40,
  choices: settledClicks,
  checks: checkTable,
});

export const settledPages = tableTest({
  id: "settled-pages",
  description: "each click settles before the next, and every page matches its snapshot",
  opening: generated("deal", dealt(["Ada", "Sam", "Kim"])),
  maxSteps: 40,
  choices: settledClicks,
  checks: checkPages,
});

export const interleavedLobby = tableTest({
  id: "interleaved-lobby",
  description:
    "the host edits settings and starts while replies and renders are still on their way",
  opening: generated("gather", lobby(["Ada", "Sam"])),
  maxSteps: 25,
  choices: interleavings,
});
