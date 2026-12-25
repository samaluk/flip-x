import { isDeepStrictEqual } from "node:util";

import {
  assert,
  choice,
  type Choice,
  type CheckWorld,
  type HostSend,
  expect,
  g,
  generated,
  reply,
  test,
  type World,
} from "@anomaly/tear/mbt";

import type { MatchRequest } from "@/game/protocol/match-protocol";
import { type CardFace, stackedDeck } from "@/tests/builders/cards";

import { playerHost, type RoomView, workerHost } from "./hosts";
import { type Outcome, outcomeOf } from "@/tests/traces/outcome";

import { checkTable, isAtRest, isSettled, type Remembered, type TableView } from "./invariants";
import type { PlayerView } from "./player-page";
import {
  type DealStep,
  type EnvStep,
  FILLER,
  type PlayerAction,
  type PlayerName,
  sessionOf,
  type TableStep,
} from "./table-steps";

export type PlayedTrace = { cards: CardFace[]; steps: TableStep[]; expected: Outcome };

export type TableState = Remembered & {
  matchId: string | null;
  openingVersion: number;
  stepsPlayed: number;
  held: string[];
};
type TableWorld = World<TableState, any, any>;

const LONGEST_RETRY_MS = 17_000;
const PAST_REPLY_LIFETIME_MS = 5 * 60_000 + 1;
/** The last steps only repair the network, until every trial ends with everyone in agreement. */
const HEALING_STEPS = 14;

const isSame = (left: TableStep, right: TableStep) => isDeepStrictEqual(left, right);

const roomNode = (matchId: string) => `do:MatchRoom/${matchId}`;
const nodesIn = (snapshots: unknown) => snapshots as Record<string, unknown>;
const sendTo = ({ hosts }: Pick<TableWorld, "hosts">, host: string, action: unknown) =>
  (hosts as Record<string, HostSend>)[host]!.send(action);
const roomOf = ({ snapshots, state }: Pick<TableWorld, "snapshots" | "state">) =>
  state.matchId ? (nodesIn(snapshots)[roomNode(state.matchId)] as RoomView | undefined) : null;

const send = (matchId: string, sessionId: string, request: MatchRequest) =>
  choice<TableStep>({
    worker: {
      method: "POST",
      path: `/matches/${matchId}/requests`,
      body: { sessionId, id: `setup-${request.type}`, request },
    },
  });

function dealtCards(sessionId: string, path: string) {
  return generated(
    "deal",
    g.object({
      worker: g.object({
        method: g.constant("POST" as const),
        path: g.constant(path),
        deal: g.object({
          sessionId: g.constant(sessionId),
          cards: g.array(g.element<CardFace>(["flip_three", "freeze", 3, "second_chance"]), {
            minLen: 0,
            maxLen: 8,
          }),
        }),
      }),
    }),
  ) as Choice<TableStep>;
}

/** The body the Worker gets for a deal: opening hands in seat order, then the generated cards. */
function dealBody({ sessionId, cards }: DealStep["deal"], playerCount: number) {
  const opening = Array.from({ length: playerCount }, (_, seat) => seat + 1);
  const drawPile = stackedDeck([...opening, ...cards, ...FILLER]);
  const deterministicStart = { roundSeed: { drawPile } };
  const request = { type: "START_MATCH", expectedVersion: 0, deterministicStart };
  return { sessionId, id: "setup-START_MATCH", request };
}

export function tableSystem({
  id,
  description,
  players,
  start,
  maxSteps,
  hasFaults,
  cover,
  bug,
  trace,
}: {
  id: string;
  description: string;
  players: PlayerName[];
  start: "in the lobby" | "with cards dealt";
  maxSteps: number;
  hasFaults: boolean;
  cover?: Record<string, number>;
  bug?: string;
  /** Plays exactly these steps instead of exploring, then checks what they led to. */
  trace?: PlayedTrace;
}) {
  const [hostPlayer, ...guests] = players as [PlayerName, ...PlayerName[]];
  const pageOf = (w: Pick<TableWorld, "snapshots">, player: PlayerName) =>
    nodesIn(w.snapshots)[player] as PlayerView | null;
  const pages = (w: Pick<TableWorld, "snapshots">) =>
    Object.fromEntries(players.map((player) => [player, pageOf(w, player)!]));
  const isOpen = (w: Pick<TableWorld, "snapshots">) => players.every((player) => pageOf(w, player));

  function setupStep(w: TableWorld): Choice<TableStep> {
    const { matchId } = w.state;
    const room = roomOf(w);
    if (!matchId || !room) {
      const body = { sessionId: sessionOf(hostPlayer), hostName: hostPlayer };
      return choice<TableStep>({ worker: { method: "POST", path: "/matches", body } });
    }
    const guest = guests.find((player) => !(sessionOf(player) in room.truth));
    if (guest) {
      return send(matchId, sessionOf(guest), { type: "JOIN", playerName: guest });
    }
    if (start === "with cards dealt" && room.version === 0) {
      const path = `/matches/${matchId}/requests`;
      const deal = { sessionId: sessionOf(hostPlayer), cards: trace?.cards ?? [] };
      return trace
        ? choice<TableStep>({ worker: { method: "POST", path, deal } })
        : dealtCards(deal.sessionId, path);
    }
    return choice<TableStep>({ [hostPlayer]: { do: "open", matchId } });
  }

  /** On a good network nothing hides between two paints, so everyone paints at once. */
  const paintsTogether = !hasFaults && !trace;

  function pageSteps(w: TableWorld): Choice<TableStep>[] {
    const unpainted = players.find((player) => pageOf(w, player)!.isPaintWaiting);
    if (paintsTogether && unpainted) {
      return [choice<TableStep>({ [unpainted]: { do: "paint" } })];
    }
    return players.flatMap((player) => {
      const page = pageOf(w, player)!;
      return [
        ...(page.isPaintWaiting ? [choice<TableStep>({ [player]: { do: "paint" } }, 5)] : []),
        ...page.controls.map((control) =>
          choice<TableStep>({ [player]: { do: "click", control } }, 3),
        ),
      ];
    });
  }

  /** The trace's next step. A step that waits on the planted bug has nothing to do without it. */
  function traceSteps(w: TableWorld, steps: readonly TableStep[]): Choice<TableStep>[] {
    const unseen = players.find((player) => pageOf(w, player)!.isPaintWaiting);
    if (w.state.stepsPlayed === 0 && unseen) {
      return [choice<TableStep>({ [unseen]: { do: "paint" } })];
    }
    const next = steps
      .slice(w.state.stepsPlayed)
      .findIndex((step) => w.bug !== undefined || !("analytics" in step));
    return next === -1 ? [] : [choice(steps[w.state.stepsPlayed + next]!)];
  }

  function stepsPlayedAfter(w: TableWorld, steps: readonly TableStep[], step: TableStep) {
    const { stepsPlayed } = w.state;
    const isOpening = stepsPlayed === 0 && players.some((p) => pageOf(w, p)!.isPaintWaiting);
    return isOpening
      ? 0
      : steps.findIndex((played, at) => at >= stepsPlayed && isSame(played, step)) + 1;
  }

  function healingSteps(w: TableWorld): Choice<TableStep>[] {
    if (isSettled({ players: pages(w), held: w.state.held })) {
      return [];
    }
    const [link] = w.state.held;
    if (link) {
      return [choice<TableStep>({ env: { kind: "release", link } })];
    }
    const waiting = players.find((player) => pageOf(w, player)!.isPaintWaiting);
    if (waiting) {
      return [choice<TableStep>({ [waiting]: { do: "paint" } })];
    }
    return [choice<TableStep>({ env: { kind: "advance", by: { ms: LONGEST_RETRY_MS } } })];
  }

  function faults(w: TableWorld): Choice<TableStep>[] {
    const { held, matchId } = w.state;
    const isAnyoneOffline = players.some((player) => !pageOf(w, player)!.isConnected);
    const links = players.flatMap((player) => [`${player}>worker`, `worker>${player}`]);
    const advance = (ms: number, weight: number) =>
      choice<TableStep>({ env: { kind: "advance", by: { ms } } }, weight);
    return [
      ...links.map((link) =>
        held.includes(link)
          ? choice<TableStep>({ env: { kind: "release", link } }, 3)
          : choice<TableStep>({ env: { kind: "hold", link } }),
      ),
      ...players.map((player) =>
        choice<TableStep>({ env: { kind: "cut", between: [player, "worker"] } }),
      ),
      ...players.flatMap((player) => [
        choice<TableStep>({ [player]: { do: "return", event: "online" } }),
        choice<TableStep>({ [player]: { do: "return", event: "visibilitychange" } }),
      ]),
      advance(1_000, isAnyoneOffline ? 6 : 1),
      advance(11_000, 1),
      advance(40_000, 1),
      advance(PAST_REPLY_LIFETIME_MS, 1),
      choice<TableStep>({ worker: { kind: "reset-isolate", isolate: "MatchRoom" } }),
      // Tear cuts an evicted node's sockets without telling anyone, like a network that just dies.
      choice<TableStep>({ env: { kind: "evict", node: roomNode(matchId!) } }),
      choice<TableStep>({ env: { kind: "restart", host: "worker" } }),
    ];
  }

  function remember(w: TableWorld, step: TableStep) {
    const { state } = w;
    state.settledClick = null;
    if (!isOpen(w)) {
      return;
    }
    state.stepsPlayed = trace ? stepsPlayedAfter(w, trace.steps, step) : 0;
    const [target, action] = Object.entries(step)[0] as [PlayerName, PlayerAction];
    if (action.do === "click" && isSettled({ players: pages(w), held: state.held })) {
      const { sent } = pageOf(w, target)!;
      const { control } = action;
      state.settledClick = { player: target, control, sentBefore: sent.length };
    }
    for (const player of players) {
      state.shown[player] = pageOf(w, player)?.snapshot?.version ?? 0;
    }
  }

  function changeNetwork(w: TableWorld, step: EnvStep) {
    const { state, env } = w;
    switch (step.kind) {
      case "hold":
      case "release": {
        const [from] = step.link.split(">") as [PlayerName];
        state.held = state.held.filter((link) => link !== step.link);
        delete state.silentSince[from];
        if (step.kind === "release") {
          env.release(step.link);
          return;
        }
        state.held.push(step.link);
        if (from !== ("worker" as string)) {
          state.silentSince[from] = Number(w.nowNs / BigInt(1_000_000));
        }
        env.hold(step.link);
        return;
      }
      case "cut":
        env.cut(step.between.join(">"));
        return;
      case "advance":
        env.advance(step.by.ms);
        return;
      case "evict":
        env.evict(step.node);
        return;
      case "restart":
        env.restart(step.host);
        return;
      default:
        step satisfies never;
    }
  }

  function tableView(w: CheckWorld<any, any, any>): TableView {
    return {
      players: pages(w),
      room: roomOf(w)!,
      held: w.state.held,
      openingVersion: w.state.openingVersion,
      nowMs: Number(w.nowNs / BigInt(1_000_000)),
    };
  }

  function checkSecrets(deliveries: TableWorld["deliveries"]) {
    for (const { to, payload } of deliveries ?? []) {
      const isLeak =
        players.some((player) => player === to) &&
        /drawPile|session-/.test(JSON.stringify(payload));
      assert(!isLeak, "players-never-see-secrets", to);
    }
  }

  function checkTraceEnd(w: CheckWorld<any, any, any>, played: PlayedTrace, view: TableView) {
    if (traceSteps(w as unknown as TableWorld, played.steps).length === 0) {
      const outcome = outcomeOf(view.room.version, players, (player) => view.players[player]!);
      expect(outcome, "trace-ends-as-recorded").toEqual(played.expected);
    }
  }

  function labelsFor(view: TableView) {
    const { replies, isAsleep } = view.room;
    const seats = players.map((player) => ({ player, page: view.players[player]! }));
    return {
      disconnected: seats.some(({ page }) => !page.isConnected),
      hibernated: isAsleep,
      "opponent-first": seats.some(({ page }) =>
        page.sent.some(({ outcome }) => outcome === "StaleGameState"),
      ),
      "reply-not-seen": seats.some(({ player, page }) =>
        page.sent.some(
          ({ outcome, expectedVersion }) =>
            outcome === "pending" &&
            replies.some(
              (saved) =>
                saved.sessionId === sessionOf(player) && saved.version === expectedVersion + 1,
            ),
        ),
      ),
      "player-went-offline": seats.some(({ page }) =>
        page.snapshot?.players.some(({ isOnline }) => !isOnline),
      ),
      "reply-forgotten": replies.some(({ expiresAt }) => expiresAt <= view.nowMs),
      settled: isSettled(view),
      "round-over": seats.some(({ page }) => page.snapshot?.roundStatus === "completed"),
    };
  }

  const hosts = {
    ...Object.fromEntries(players.map((player) => [player, playerHost()])),
    worker: workerHost(),
  };

  return test<TableStep, TableState, typeof hosts, ["analytics"]>({
    id,
    description,
    maxSteps,
    ...(cover ? { cover } : {}),
    ...(bug ? { bug } : {}),
    hosts,
    services: ["analytics"],
    links: {
      ...Object.fromEntries(players.map((player) => [player, ["worker"]])),
      worker: ["do:MatchRoom/*", "do:LobbyCode/*", "do:SessionLimits/*"],
      "do:MatchRoom/*": ["do:SessionLimits/*", "analytics"],
    },
    horizonMs: 0,
    state: () => ({
      matchId: null,
      openingVersion: 0,
      stepsPlayed: 0,
      held: [],
      shown: {},
      silentSince: {},
      settledClick: null,
    }),
    choices(w: TableWorld) {
      const answers = w.calls.map((call) =>
        choice<TableStep>({ analytics: { call: call.id, part: reply.json(200, {}) } }, 3),
      );
      if (!isOpen(w)) {
        return answers.length > 0 ? answers : [setupStep(w)];
      }
      if (trace) {
        return traceSteps(w, trace.steps);
      }
      if (w.step > maxSteps - HEALING_STEPS) {
        return answers.length > 0 ? answers : healingSteps(w);
      }
      return [...answers, ...pageSteps(w), ...(hasFaults ? faults(w) : [])];
    },
    act(w: TableWorld, step) {
      remember(w, step);
      if ("env" in step) {
        changeNetwork(w, step.env);
      } else if ("analytics" in step) {
        w.services.analytics!.reply(step.analytics.call, step.analytics.part);
      } else if ("worker" in step) {
        const { worker } = step;
        const request =
          "deal" in worker
            ? {
                method: worker.method,
                path: worker.path,
                body: dealBody(worker.deal, players.length),
              }
            : worker;
        sendTo(w, "worker", request);
      } else {
        const [[player, action]] = Object.entries(step) as [[PlayerName, PlayerAction]];
        const isForAll = action.do === "open" || (action.do === "paint" && paintsTogether);
        const targets = isForAll ? players : [player];
        w.state.openingVersion = action.do === "open" ? roomOf(w)!.version : w.state.openingVersion;
        targets.forEach((target) => sendTo(w, target, action));
      }
    },
    reply(w: TableWorld, sent, answer) {
      if (sent.host !== "worker" || "kind" in (sent.action as object)) {
        return;
      }
      const { status, body } = answer as {
        status: number;
        body: { matchId?: string; rejected?: unknown };
      };
      assert(status === 200 && !body.rejected, "setup-succeeds", JSON.stringify(body));
      w.state.matchId ??= body.matchId ?? null;
    },
    check(w) {
      if (!isOpen(w)) {
        return;
      }
      const view = tableView(w);
      checkTable(view, w.state as Remembered);
      checkSecrets(w.deliveries);
      Object.entries(labelsFor(view)).forEach(([label, isSeen]) => isSeen && w.collect(label));
      if (trace) {
        checkTraceEnd(w, trace, view);
      } else {
        const stuck = players.filter((player) => !isAtRest(view.players[player]!));
        assert(w.step < maxSteps || isSettled(view), "everyone-recovers", stuck.join());
      }
    },
  });
}
