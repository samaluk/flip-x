type Listener = (event: { data?: unknown; code?: number }) => void;

/** Real sockets whose traffic can be held back in either direction, or cut. */
export class HeldNetwork {
  readonly #held = new Set<"in" | "out">();
  readonly #waiting = { in: [] as Array<() => void>, out: [] as Array<() => void> };
  readonly #open = new Set<HeldSocket>();
  /** Grows with everything sent or received, so a test can tell when the network is quiet. */
  traffic = 0;

  readonly WebSocket: new (url: string) => object;

  constructor(
    RealSocket: typeof WebSocket,
    private readonly onArrival: () => void,
  ) {
    const network = this;
    this.WebSocket = class extends HeldSocket {
      constructor(url: string) {
        super(network, () => new RealSocket(url));
        network.#open.add(this);
      }
    };
  }

  pass(direction: "in" | "out", deliver: () => void) {
    this.traffic += 1;
    if (this.#held.has(direction)) {
      this.#waiting[direction].push(deliver);
    } else {
      deliver();
    }
    if (direction === "in") {
      this.onArrival();
    }
  }

  hold(direction: "in" | "out") {
    this.#held.add(direction);
  }

  release(direction: "in" | "out") {
    this.#held.delete(direction);
    this.#waiting[direction].splice(0).forEach((deliver) => deliver());
  }

  /** Loses everything on its way and breaks the connection, as each side finds out by itself. */
  cut() {
    this.#waiting.in = [];
    this.#waiting.out = [];
    for (const socket of this.#open) {
      this.#open.delete(socket);
      socket.breakOff();
    }
  }
}

class HeldSocket {
  readonly #listeners = new Map<string, Listener[]>();
  #real: WebSocket | null = null;
  #isOver = false;

  constructor(
    private readonly network: HeldNetwork,
    connect: () => WebSocket,
  ) {
    network.pass("out", () => {
      if (this.#isOver) {
        return;
      }
      const real = connect();
      this.#real = real;
      real.addEventListener("open", () => this.#receive("open", {}));
      real.addEventListener("message", ({ data }) => this.#receive("message", { data }));
      real.addEventListener("close", ({ code }) => this.#receive("close", { code }));
    });
  }

  addEventListener(type: string, listener: Listener) {
    this.#listeners.set(type, [...(this.#listeners.get(type) ?? []), listener]);
  }

  send(data: string) {
    this.network.pass("out", () => this.#real?.send(data));
  }

  close() {
    this.network.pass("out", () => this.#real?.close());
  }

  breakOff() {
    this.#receive("close", { code: 1006 });
    this.#isOver = true;
    (this.#real as (WebSocket & { terminate?: () => void }) | null)?.terminate?.();
  }

  #receive(type: string, event: Parameters<Listener>[0]) {
    if (this.#isOver) {
      return;
    }
    this.network.pass("in", () => {
      this.#listeners.get(type)?.forEach((listener) => listener(event));
    });
  }
}
