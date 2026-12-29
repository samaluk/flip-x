import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { callEngine } from "@/game/logic/wasm-module";
import { MatchSnapshot } from "@/game/logic/match-snapshot";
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
  generation: Schema.Number,
  table: Schema.NullOr(
    MatchSnapshot.mapFields(({ version, viewerPlayerId, activePlayerId }) => ({
      version,
      viewerPlayerId,
      activePlayerId,
    })),
  ),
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
        replace: Schema.Boolean,
        turn: Schema.NullOr(
          Schema.Struct({ playerId: Schema.String, action: Schema.Literals(["hit", "stay"]) }),
        ),
        settle: Schema.NullOr(Schema.String),
        retry: Schema.NullOr(Schema.Number),
        heartbeat: Schema.NullOr(Schema.Number),
        frames: Schema.Array(ClientFrame),
      }),
    }),
  }),
);

export type MatchReply = Result.Result<{ version: number }, AppError>;
type MatchView = {
  snapshot: MatchSnapshot | null | undefined;
  onScreen: MatchSnapshot | null;
  isConnected: boolean;
  pending: readonly MatchRequest[];
};

type Input =
  | { type: "connect" | "open" | "close" | "beat" | "resume" | "disconnect" | "reconnect" }
  | { type: "request"; id: string; request: MatchRequest }
  | typeof ServerFrame.Type;

type Network = ReturnType<typeof decodeNetwork>["network"];

function matchView(snapshot: MatchView["snapshot"], { connection, effects }: Network): MatchView {
  return {
    snapshot,
    onScreen:
      effects.turn && snapshot ? { ...snapshot, optimisticTurn: effects.turn } : (snapshot ?? null),
    isConnected: connection.connected,
    pending: connection.queue.map((f) => f.request),
  };
}

export class MatchConnection {
  #view: MatchView = { snapshot: undefined, onScreen: null, isConnected: false, pending: [] };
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

  #open(generation: number) {
    clearTimeout(this.#retry);
    const socket = new WebSocket(this.#url);
    this.#socket = socket;
    socket.addEventListener("open", () => this.#dispatch({ type: "open" }, generation));
    socket.addEventListener("close", () => this.#dispatch({ type: "close" }, generation));
    socket.addEventListener("message", ({ data }) => this.#dispatch(decodeFrame(data), generation));
  }

  #dispatch(input: Input, generation?: number) {
    const event = {
      ...input,
      session: this.#sessionId,
      generation,
      now: Date.now(),
      jitter: Math.random(),
    };
    const { network } = decodeNetwork(
      callEngine({ network: { connection: this.#connection, event } }),
    );
    const { connection, effects } = network;
    this.#connection = connection;
    this.#apply(effects, connection.generation);
    if (effects.notify) {
      const snapshot =
        effects.replace && "snapshot" in input ? input.snapshot : this.#view.snapshot;
      this.#view = matchView(snapshot, network);
      this.#listeners.forEach((listener) => listener());
    }
    if (effects.settle !== null && "outcome" in input) {
      const resolve = this.#callbacks.get(effects.settle);
      this.#callbacks.delete(effects.settle);
      const { outcome } = input;
      resolve?.(
        "accepted" in outcome ? Result.succeed(outcome.accepted) : Result.fail(outcome.rejected),
      );
    }
  }

  #apply(effects: Network["effects"], generation: number) {
    if (effects.close) {
      const socket = this.#socket;
      this.#socket = null;
      clearInterval(this.#heartbeat);
      clearTimeout(this.#retry);
      socket?.close();
    }
    if (effects.open) this.#open(generation);
    if (effects.heartbeat !== null) {
      clearInterval(this.#heartbeat);
      this.#heartbeat = setInterval(
        () => this.#dispatch({ type: "beat" }, generation),
        effects.heartbeat,
      );
    }
    if (effects.retry !== null) this.#retry = setTimeout(this.connect, effects.retry);
    for (const frame of effects.frames) this.#socket?.send(encodeFrame(frame));
  }
}
