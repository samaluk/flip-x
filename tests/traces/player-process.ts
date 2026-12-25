/* oxlint-disable landmines/no-test-doubles -- Moves the clock, and holds real sockets back. */
/** One player's browser for `run-on-workerd.ts`: the page Tear drives, on real sockets. */
import type { PlayerAction } from "@/tests/tear/table-steps";

import { HeldNetwork } from "./held-socket";

export type PlayerCommand =
  | PlayerAction
  | { do: "hold" | "release"; direction: "in" | "out" }
  | { do: "cut" }
  | { do: "advance"; ms: number }
  | { do: "observe"; read: "status" | "page" }
  | { do: "paint"; read: "page" };

const [, , sessionId = ""] = process.argv;
const realTimers = { setTimeout, now: Date.now.bind(Date) };

/** Timers and `Date` that move only when the test says so. */
class Clock {
  readonly #timers = new Map<number, { at: number; run: () => void; every?: number }>();
  #aheadMs = 0;
  #now = 0;
  #lastId = 0;

  install() {
    const set = (run: () => void, ms = 0, every?: number) => {
      this.#lastId += 1;
      this.#timers.set(this.#lastId, { at: this.#now + ms, run, ...(every ? { every } : {}) });
      return this.#lastId;
    };
    const clear = (id: number) => this.#timers.delete(id);
    Date.now = () => realTimers.now() + this.#aheadMs;
    Object.assign(globalThis, {
      setTimeout: (run: () => void, ms?: number) => set(run, ms),
      setInterval: (run: () => void, ms: number) => set(run, ms, ms),
      clearTimeout: clear,
      clearInterval: clear,
    });
  }

  get untilNext() {
    const times = [...this.#timers.values()].map(({ at }) => at);
    return times.length > 0 ? Math.max(0, Math.min(...times) - this.#now) : null;
  }

  advance(ms: number) {
    this.#now += ms;
    this.#aheadMs += ms;
    for (const [id, timer] of [...this.#timers].filter(([, { at }]) => at <= this.#now)) {
      if (timer.every) {
        timer.at += timer.every;
      } else {
        this.#timers.delete(id);
      }
      timer.run();
    }
  }
}

const clock = new Clock();
clock.install();
const network = new HeldNetwork(WebSocket, () => process.send!("arrival"));
Object.assign(globalThis, { WebSocket: network.WebSocket });
const { openPlayer } = await import("@/tests/tear/open-player");
let page: ReturnType<typeof openPlayer> | null = null;

function perform(command: PlayerCommand) {
  switch (command.do) {
    case "open":
      page = openPlayer(command.matchId, sessionId);
      return;
    case "click":
      page?.clickControl(command.control);
      return;
    case "paint":
      page?.paint();
      return;
    case "hold":
      network.hold(command.direction);
      return;
    case "release":
      network.release(command.direction);
      return;
    case "cut":
      network.cut();
      return;
    case "advance":
      clock.advance(command.ms);
      return;
    case "observe":
      return;
    default:
      command satisfies never;
  }
}

process.on("message", async ({ id, command }: { id: number; command: PlayerCommand }) => {
  const before = network.traffic;
  perform(command);
  await new Promise((resolve) => realTimers.setTimeout(resolve, 0));
  const view = "read" in command && command.read === "page" ? (page?.describePage() ?? null) : null;
  process.send!({
    id,
    view,
    untilNext: clock.untilNext,
    traffic: network.traffic,
    trafficChanged: network.traffic !== before,
  });
});
process.send!({ id: 0, view: null, untilNext: null, traffic: 0, trafficChanged: false });
