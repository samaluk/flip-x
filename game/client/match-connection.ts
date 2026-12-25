import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import type { AppError } from "@/shared/lib/errors/domain";
import {
  ClientFrame,
  HEARTBEAT_MS,
  type MatchRequest,
  ServerFrame,
} from "@/game/protocol/match-protocol";

const FIRST_RETRY_MS = 500;
const LONGEST_RETRY_MS = 16_000;
/** A live connection is never silent for longer, because every heartbeat gets an answer. */
const LONGEST_SILENCE_MS = HEARTBEAT_MS + 2_000;

const encodeFrame = Schema.encodeSync(Schema.fromJsonString(ClientFrame));
const decodeFrame = Schema.decodeUnknownSync(Schema.fromJsonString(ServerFrame));

export type MatchReply = Result.Result<{ version: number }, AppError>;
type PendingRequest = { request: MatchRequest; resolve: (reply: MatchReply) => void };

export type MatchView = {
  /** Undefined until the match first answers, and null when it doesn't exist. */
  snapshot: MatchSnapshot | null | undefined;
  isConnected: boolean;
  pending: readonly MatchRequest[];
};

/**
 * One player's live link to a match. It reconnects by itself and sends every unanswered request
 * again under the same id, so a lost reply never costs or repeats a move.
 */
export class MatchConnection {
  #view: MatchView = { snapshot: undefined, isConnected: false, pending: [] };
  readonly #url: string;
  readonly #sessionId: string;
  readonly #listeners = new Set<() => void>();
  readonly #pending = new Map<string, PendingRequest>();
  #socket: WebSocket | null = null;
  #retries = 0;
  #retryTimer: ReturnType<typeof setTimeout> | undefined;
  #heartbeat: ReturnType<typeof setInterval> | undefined;
  #isAwaitingPong = false;
  #lastHeardAt = 0;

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

  readonly connect = () => {
    if (this.#socket) {
      return;
    }
    clearTimeout(this.#retryTimer);
    const socket = new WebSocket(this.#url);
    this.#socket = socket;
    this.#lastHeardAt = Date.now();
    this.#startHeartbeat({ isAwaitingPong: true });
    socket.addEventListener("open", () => this.#greet(socket));
    socket.addEventListener("message", ({ data }) => this.#receive(socket, data));
    socket.addEventListener("close", () => this.#lose(socket));
  };

  /** Connects anew. A socket from before the network changed can look open for long after it died. */
  readonly reconnect = () => {
    const oldSocket = this.#socket;
    this.#forgetSocket();
    this.#show({ isConnected: false });
    this.connect();
    oldSocket?.close();
  };

  /** Catches up after the page was away, when its heartbeat may have stood still. */
  readonly resume = () => {
    if (!this.#socket || Date.now() - this.#lastHeardAt > LONGEST_SILENCE_MS) {
      this.reconnect();
    }
  };

  readonly disconnect = () => {
    const socket = this.#socket;
    this.#forgetSocket();
    clearTimeout(this.#retryTimer);
    socket?.close();
  };

  readonly request = (request: MatchRequest): Promise<MatchReply> => {
    const id = crypto.randomUUID();
    return new Promise((resolve) => {
      this.#pending.set(id, { request, resolve });
      this.#show({ pending: this.#pendingRequests() });
      if (this.#view.isConnected) {
        this.#send({ type: "request", id, request });
      }
    });
  };

  #greet(socket: WebSocket) {
    if (socket !== this.#socket) {
      return;
    }
    this.#retries = 0;
    this.#startHeartbeat({ isAwaitingPong: false });
    this.#send({ type: "hello", sessionId: this.#sessionId });
    for (const [id, { request }] of this.#pending) {
      this.#send({ type: "request", id, request });
    }
    this.#show({ isConnected: true });
  }

  #receive(socket: WebSocket, data: unknown) {
    if (socket !== this.#socket) {
      return;
    }
    this.#lastHeardAt = Date.now();
    const frame = decodeFrame(data);
    switch (frame.type) {
      case "snapshot":
        this.#show({ snapshot: frame.snapshot });
        return;
      case "reply": {
        const pending = this.#pending.get(frame.id);
        this.#pending.delete(frame.id);
        this.#show({ pending: this.#pendingRequests() });
        pending?.resolve(
          "accepted" in frame.outcome
            ? Result.succeed(frame.outcome.accepted)
            : Result.fail(frame.outcome.rejected),
        );
        return;
      }
      case "pong":
        this.#isAwaitingPong = false;
        return;
      default:
        frame satisfies never;
    }
  }

  #startHeartbeat({ isAwaitingPong }: { isAwaitingPong: boolean }) {
    clearInterval(this.#heartbeat);
    this.#isAwaitingPong = isAwaitingPong;
    this.#heartbeat = setInterval(() => this.#beat(), HEARTBEAT_MS);
  }

  /**
   * A phone that changes networks often keeps a socket that looks open but is dead. A browser also
   * waits minutes for one that never opens, so opening may take no longer than one heartbeat.
   */
  #beat() {
    if (this.#isAwaitingPong && this.#socket) {
      const deadSocket = this.#socket;
      this.#lose(deadSocket);
      deadSocket.close();
      return;
    }
    this.#isAwaitingPong = true;
    this.#send({ type: "ping" });
  }

  #lose(socket: WebSocket) {
    if (socket !== this.#socket) {
      return;
    }
    this.#forgetSocket();
    this.#show({ isConnected: false });
    const delay = Math.min(FIRST_RETRY_MS * 2 ** this.#retries, LONGEST_RETRY_MS);
    this.#retries += 1;
    this.#retryTimer = setTimeout(this.connect, delay * (0.5 + Math.random() / 2));
  }

  #forgetSocket() {
    this.#socket = null;
    clearInterval(this.#heartbeat);
  }

  #pendingRequests() {
    return [...this.#pending.values()].map(({ request }) => request);
  }

  #send(frame: ClientFrame) {
    this.#socket?.send(encodeFrame(frame));
  }

  #show(change: Partial<MatchView>) {
    this.#view = { ...this.#view, ...change };
    this.#listeners.forEach((listener) => listener());
  }
}
