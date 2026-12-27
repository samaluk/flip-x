import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { callEngine } from "@/game/logic/wasm-module";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import type { AppError } from "@/shared/lib/errors/domain";
import {
  ClientFrame,
  type MatchRequest,
  RequestEnvelope,
  ServerFrame,
} from "@/game/protocol/match-protocol";

const encodeFrame = Schema.encodeSync(Schema.fromJsonString(ClientFrame));
const decodeFrame = Schema.decodeUnknownSync(Schema.fromJsonString(ServerFrame));

const Connection = Schema.Struct({
  connected: Schema.Boolean,
  opening: Schema.Boolean,
  waiting: Schema.Boolean,
  heard: Schema.Number,
  delay: Schema.Number,
  queue: Schema.Array(Schema.Struct({ type: Schema.Literal("request"), ...RequestEnvelope })),
});
const decodeNetwork = Schema.decodeUnknownSync(
  Schema.Struct({
    network: Schema.Struct({
      connection: Connection,
      effects: Schema.Struct({
        open: Schema.Boolean,
        close: Schema.Boolean,
        notify: Schema.Boolean,
        retry: Schema.NullOr(Schema.Number),
        heartbeat: Schema.NullOr(Schema.Number),
        frames: Schema.Array(ClientFrame),
      }),
    }),
  }),
);

export type MatchReply = Result.Result<{ version: number }, AppError>;
export type MatchView = {
  snapshot: MatchSnapshot | null | undefined;
  isConnected: boolean;
  pending: readonly MatchRequest[];
};

type Input =
  | { type: "connect" | "open" | "close" | "beat" | "resume" | "disconnect" | "reconnect" }
  | { type: "request"; id: string; request: MatchRequest }
  | typeof ServerFrame.Type;

function networkEvent(input: Input, session: string) {
  const { type: kind } = input;
  return {
    kind,
    session: session,
    now: Date.now(),
    jitter: kind === "close" || kind === "beat" ? Math.random() : 0,
    id: "id" in input ? input.id : undefined,
    request: kind === "request" ? input.request : undefined,
  };
}

export class MatchConnection {
  #view: MatchView = { snapshot: undefined, isConnected: false, pending: [] };
  #connection: typeof Connection.Type | undefined;
  readonly #url: string;
  readonly #sessionId: string;
  readonly #listeners = new Set<() => void>();
  readonly #callbacks = new Map<string, (reply: MatchReply) => void>();
  #socket: WebSocket | null = null;
  #retry: ReturnType<typeof setTimeout> | undefined;
  #heartbeat: ReturnType<typeof setInterval> | undefined;

  constructor(matchServerUrl: string, matchId: string, sessionId: string) {
    const url = new URL(`/matches/${matchId}/socket`, matchServerUrl);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    this.#url = url.href;
    this.#sessionId = sessionId;
  }

  readonly getView = () => this.#view;
  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  readonly connect = () => this.#dispatch({ type: "connect" });
  readonly reconnect = () => this.#dispatch({ type: "reconnect" });
  readonly resume = () => this.#dispatch({ type: "resume" });
  readonly disconnect = () => this.#dispatch({ type: "disconnect" });

  readonly request = (request: MatchRequest): Promise<MatchReply> => {
    const id = crypto.randomUUID();
    return new Promise((resolve) => {
      this.#callbacks.set(id, resolve);
      this.#dispatch({ type: "request", id, request });
    });
  };

  #open() {
    clearTimeout(this.#retry);
    const socket = new WebSocket(this.#url);
    this.#socket = socket;
    socket.addEventListener("open", () => {
      if (socket === this.#socket) this.#dispatch({ type: "open" });
    });
    socket.addEventListener("close", () => {
      if (socket === this.#socket) this.#dispatch({ type: "close" });
    });
    socket.addEventListener("message", ({ data }) => {
      if (socket !== this.#socket) return;
      this.#dispatch(decodeFrame(data));
    });
  }

  #dispatch(input: Input) {
    const { type: kind } = input;
    const event = networkEvent(input, this.#sessionId);
    const {
      network: { connection, effects },
    } = decodeNetwork(callEngine({ network: { connection: this.#connection, event } }));
    this.#connection = connection;
    this.#apply(effects);
    if (effects.notify) {
      this.#view = {
        snapshot: kind === "snapshot" ? input.snapshot : this.#view.snapshot,
        isConnected: connection.connected,
        pending: connection.queue.map((f) => f.request),
      };
      this.#listeners.forEach((listener) => listener());
    }
    if (kind === "reply") {
      const resolve = this.#callbacks.get(input.id);
      this.#callbacks.delete(input.id);
      const { outcome } = input;
      resolve?.(
        "accepted" in outcome ? Result.succeed(outcome.accepted) : Result.fail(outcome.rejected),
      );
    }
  }

  #apply(effects: ReturnType<typeof decodeNetwork>["network"]["effects"]) {
    if (effects.close) {
      const socket = this.#socket;
      this.#socket = null;
      clearInterval(this.#heartbeat);
      clearTimeout(this.#retry);
      socket?.close();
    }
    if (effects.open) this.#open();
    if (effects.heartbeat !== null) {
      clearInterval(this.#heartbeat);
      this.#heartbeat = setInterval(() => this.#dispatch({ type: "beat" }), effects.heartbeat);
    }
    if (effects.retry !== null) this.#retry = setTimeout(this.connect, effects.retry);
    for (const frame of effects.frames) this.#socket?.send(encodeFrame(frame));
  }
}
