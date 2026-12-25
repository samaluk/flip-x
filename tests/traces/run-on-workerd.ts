import assert from "node:assert/strict";
import { type ChildProcess, fork } from "node:child_process";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { stackedDeck } from "@/tests/builders/cards";
import type { PlayerView } from "@/tests/tear/player-page";
import {
  FILLER,
  type EnvStep,
  type PlayerAction,
  type PlayerName,
  sessionOf,
  type TableStep,
} from "@/tests/tear/table-steps";
import { Workerd } from "@/tests/worker/workerd";

import type { MatchTrace } from "./match-traces";
import { type Outcome, outcomeOf } from "./outcome";
import type { PlayerCommand } from "./player-process";

const PLAYER_PROCESS = path.join(import.meta.dirname, "player-process.ts");
const QUIET_MS = 15;
const QUIET_SAMPLES = 3;

type Answer = {
  id: number;
  view: PlayerView | null;
  untilNext: number | null;
  traffic: number;
  owedAnswers: number;
  trafficChanged: boolean;
};

class PlayerProcess {
  /** Resolves when something next reaches this player, and is then replaced. */
  #nextArrival = Promise.withResolvers<void>();
  readonly #answers = new Map<number, (answer: Answer) => void>();
  #lastId = 0;

  private constructor(private readonly child: ChildProcess) {
    child.on("message", (message: Answer | "arrival") => {
      if (message === "arrival") {
        this.#nextArrival.resolve();
        this.#nextArrival = Promise.withResolvers<void>();
      } else {
        this.#answers.get(message.id)?.(message);
      }
    });
  }

  static async start(player: PlayerName, server: Workerd) {
    const child = fork(PLAYER_PROCESS, [sessionOf(player)], {
      execPath: "bun",
      execArgv: ["--conditions=development"],
      serialization: "json",
      stdio: ["ignore", "ignore", "inherit", "ipc"],
      env: { ...process.env, NEXT_PUBLIC_MATCH_SERVER_URL: server.url.href },
    });
    const started = new PlayerProcess(child);
    await new Promise<unknown>((resolve) => started.#answers.set(0, resolve));
    return started;
  }

  ask(command: PlayerCommand): Promise<Answer> {
    this.#lastId += 1;
    const id = this.#lastId;
    return new Promise((resolve) => {
      this.#answers.set(id, resolve);
      this.child.send({ id, command });
    });
  }

  arrival() {
    return this.#nextArrival.promise;
  }

  stop() {
    this.child.kill("SIGKILL");
  }
}

class WorkerdTable {
  private constructor(
    private readonly server: Workerd,
    private readonly players: ReadonlyMap<PlayerName, PlayerProcess>,
    private readonly matchId: string,
  ) {}

  static async open(trace: MatchTrace, server: Workerd, players: Map<PlayerName, PlayerProcess>) {
    const [host, ...guests] = trace.players as [PlayerName, ...PlayerName[]];
    const { matchId } = await server.createMatch(sessionOf(host), host);
    const table = new WorkerdTable(server, players, matchId);
    for (const guest of guests) {
      await table.#request(guest, { type: "JOIN", playerName: guest });
    }
    if (trace.cards) {
      const drawPile = stackedDeck([
        ...trace.players.map((_, seat) => seat + 1),
        ...trace.cards,
        ...FILLER,
      ]);
      const deterministicStart = { roundSeed: { drawPile } };
      await table.#request(host, { type: "START_MATCH", expectedVersion: 0, deterministicStart });
    }
    await table.#askAll({ do: "open", matchId });
    await table.#untilEveryoneIsOnline();
    await table.#untilQuiet();
    await table.#askAll({ do: "paint" });
    return table;
  }

  async perform(step: TableStep) {
    if ("analytics" in step) {
      const { onceArrived } = step.analytics;
      if (onceArrived !== undefined) {
        await this.server.outbound.at(onceArrived - 1);
      }
      const position = Number(step.analytics.call.split("#")[1]) - 1;
      (await this.server.outbound.at(position)).answer();
    } else if ("worker" in step) {
      await this.server.hibernate(this.matchId);
    } else if ("env" in step) {
      if (step.env.kind === "advance") {
        return this.#advance(step.env.by.ms);
      }
      await this.#changeNetwork(step.env);
    } else {
      // A trace may click what the page no longer offers, which must do nothing.
      const [[player, action]] = Object.entries(step) as [[PlayerName, PlayerAction]];
      const { trafficChanged } = await this.players.get(player)!.ask(action);
      if (action.do === "paint" && !trafficChanged) {
        return;
      }
    }
    await this.#untilQuiet();
  }

  async checkWhoIsOnline(trace: MatchTrace, step: number) {
    for (const { seenBy, players } of trace.online?.filter(({ after }) => after === step) ?? []) {
      const { view } = await this.players.get(seenBy)!.ask({ do: "observe", read: "page" });
      const shown = view!.snapshot!.players.filter(({ isOnline }) => isOnline);
      const names = shown.map(({ displayName }) => displayName);
      assert.deepEqual(names, players, `online for ${seenBy} after step ${step}`);
    }
  }

  async outcome(trace: MatchTrace): Promise<Outcome> {
    const views = new Map<PlayerName, PlayerView>();
    for (const [name, player] of this.players) {
      views.set(name, (await player.ask({ do: "observe", read: "page" })).view!);
    }
    const { match } = await this.server.room(this.matchId);
    return outcomeOf(match.version, trace.players, (name) => views.get(name)!);
  }

  async #changeNetwork(step: Exclude<EnvStep, { kind: "advance" }>) {
    switch (step.kind) {
      case "hold":
      case "release": {
        const [from, to] = step.link.split(">") as [string, string];
        const player = this.players.get((from === "worker" ? to : from) as PlayerName)!;
        await player.ask({ do: step.kind, direction: from === "worker" ? "in" : "out" });
        return;
      }
      case "cut":
        await this.players.get(step.between[0] as PlayerName)!.ask({ do: "cut" });
        return;
      case "restart":
        await this.server.restart();
        return;
      default:
        throw new Error(`workerd can't perform ${step.kind}`);
    }
  }

  /** Stops at every timer on the way, so a heartbeat gets its answer before the next one. */
  async #advance(ms: number) {
    let remaining = ms;
    while (remaining > 0) {
      const answers = await this.#askAll({ do: "observe", read: "status" });
      const due = answers.flatMap(({ untilNext }) => untilNext ?? []);
      const step = Math.min(remaining, ...due.map((until) => Math.max(1, Math.ceil(until))));
      await this.server.advanceClock(step);
      await this.#askAll({ do: "advance", ms: step });
      await this.#untilQuiet();
      remaining -= step;
    }
  }

  #request(player: PlayerName, request: object) {
    const sent = this.server.send(this.matchId, sessionOf(player), request);
    // The planted bug answers only after its analytics call, which no page is waiting on yet.
    return Promise.race([sent, this.#answerSetupCall(sent)]);
  }

  async #answerSetupCall(sent: Promise<unknown>) {
    (await this.server.outbound.at(this.server.outbound.count)).answer();
    await sent;
  }

  #askAll(command: PlayerCommand) {
    return Promise.all([...this.players.values()].map((player) => player.ask(command)));
  }

  async #untilEveryoneIsOnline() {
    const arrival = Promise.race([...this.players.values()].map((player) => player.arrival()));
    const answers = await this.#askAll({ do: "paint", read: "page" });
    const isEveryoneOnline = answers.every(({ view }) =>
      view?.snapshot?.players.every(({ isOnline }) => isOnline),
    );
    if (!isEveryoneOnline) {
      await arrival;
      await this.#untilEveryoneIsOnline();
    }
  }

  /**
   * Waits for every answer that is owed, then for news to the other players. The planted bug keeps
   * a player's answer back until its analytics call returns.
   */
  async #untilQuiet() {
    let before = -1;
    for (let samples = 0; samples < QUIET_SAMPLES; samples += 1) {
      await sleep(QUIET_MS);
      const answers = await this.#askAll({ do: "observe", read: "status" });
      const sum = (field: "traffic" | "owedAnswers") =>
        answers.reduce((total, answer) => total + answer[field], 0);
      const now = sum("traffic") + this.server.outbound.count;
      const isAnswered = sum("owedAnswers") <= this.server.outbound.waitingCount;
      samples = now === before && isAnswered ? samples : 0;
      before = now;
    }
  }
}

/** Runs a trace on real workerd: real sockets, processes, storage and restarts. Only clocks move. */
export async function runOnWorkerd(trace: MatchTrace, bug?: string): Promise<Outcome> {
  const variables: Record<string, string> = bug
    ? { PLANTED_BUG: bug, ANALYTICS_URL: "http://analytics.test" }
    : {};
  const server = await Workerd.start(variables);
  const players = new Map<PlayerName, PlayerProcess>();
  try {
    await Promise.all(
      trace.players.map(async (name) => players.set(name, await PlayerProcess.start(name, server))),
    );
    const seated = new Map(trace.players.map((name) => [name, players.get(name)!]));
    const table = await WorkerdTable.open(trace, server, seated);
    for (const [index, step] of trace.steps.entries()) {
      if (bug || !("analytics" in step)) {
        await table.perform(step);
      }
      await table.checkWhoIsOnline(trace, index);
    }
    return await table.outcome(trace);
  } finally {
    players.forEach((player) => player.stop());
    await server.stop();
  }
}
