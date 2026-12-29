import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { limitedAction, presence, Visitor, type LimitedAction } from "../game/application/delivery";
import { eventsAfter, matchCreatedEvent } from "../game/application/match-analytics";
import {
  createMatch,
  decideRequest,
  hasReply,
  lobbyFor,
  StoredRoom,
  snapshotFor,
} from "../game/application/match-room";
import {
  ClientFrame,
  MatchOutcome,
  type MatchRequest,
  ServerFrame,
} from "../game/protocol/match-protocol";
import { LobbyViewer, NewMatchRequest, RequestBody } from "../game/protocol/match-http";
import { appError } from "../game/logic/failure";
import { reportEvents } from "./analytics";
import type { Env } from "./env";
import { isWithinLimit } from "./session-limits";

const ROOM_KEY = "room";

const UNREADABLE_FRAME = 1007;
const NO_HEARTBEAT = 4000;
const NORMAL_CLOSURE = 1000;
/** What a close without a code, and one without any goodbye, are reported as. Neither may be sent. */
const NO_CODE = 1005;
const CONNECTION_LOST = 1006;

const decodeRoom = Schema.decodeUnknownSync(StoredRoom);
const decodeVisitor = Schema.decodeUnknownSync(Schema.NullOr(Visitor));
const decodeFrame = Schema.decodeUnknownResult(Schema.fromJsonString(ClientFrame));
const encodeFrame = Schema.encodeSync(Schema.fromJsonString(ServerFrame));
const encodeOutcome = Schema.encodeSync(MatchOutcome);
const decodeViewer = Schema.decodeUnknownSync(LobbyViewer);
const decodeNewMatch = Schema.decodeUnknownSync(NewMatchRequest);
const decodeBody = Schema.decodeUnknownSync(RequestBody);

const rejected = (error: Extract<MatchOutcome, { rejected: unknown }>["rejected"]) =>
  ({ rejected: error }) satisfies MatchOutcome;

/** One match. Players talk to it over WebSockets that survive while it sleeps. */
export class MatchRoom implements DurableObject {
  readonly #attempts = new Map<string, Promise<boolean>>();

  constructor(
    protected readonly state: DurableObjectState,
    protected readonly env: Env,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/import") {
      return await this.#import(await request.json());
    }
    if (request.headers.get("upgrade") === "websocket") {
      return this.#openSocket();
    }
    if (request.method === "PUT") {
      const outcome = await this.#create(decodeNewMatch(await request.json()));
      return Response.json(encodeOutcome(outcome));
    }
    if (pathname === "/lobby") {
      const viewer = request.method === "POST" ? decodeViewer(await request.json()) : undefined;
      return Response.json(await this.#lobby(viewer?.sessionId));
    }
    if (request.method === "POST") {
      const { sessionId, id, request: matchRequest } = decodeBody(await request.json());
      const outcome = await this.perform(sessionId, id, matchRequest);
      return Response.json(encodeOutcome(outcome));
    }
    return new Response(null, { status: 404 });
  }

  async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const decoded = decodeFrame(data);
    if (Result.isFailure(decoded)) {
      dismiss(socket, UNREADABLE_FRAME, "unreadable frame");
      return;
    }
    const frame = decoded.success;
    const visitor = visitorOn(socket);
    if (frame.type === "hello") {
      await this.#presence(socket, "hello", frame.sessionId);
      return;
    }
    if (!visitor) {
      dismiss(socket, UNREADABLE_FRAME, "say hello first");
      return;
    }
    if (frame.type === "ping") {
      await this.#presence(socket, "ping", visitor.sessionId);
      return;
    }
    const outcome = await this.perform(visitor.sessionId, frame.id, frame.request);
    send(socket, { type: "reply", id: frame.id, outcome });
  }

  /** A socket that can sleep doesn't answer a goodbye by itself, so the player would keep waiting. */
  async webSocketClose(socket: WebSocket, code: number): Promise<void> {
    if (code !== CONNECTION_LOST) {
      socket.close(code === NO_CODE ? NORMAL_CLOSURE : code);
    }
    await this.#presence(socket, "leave");
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    await this.#presence(socket, "leave");
  }

  protected async load(): Promise<StoredRoom | null> {
    const stored = await this.state.storage.get(ROOM_KEY);
    return stored === undefined ? null : decodeRoom(stored);
  }

  protected async save(room: StoredRoom): Promise<void> {
    await this.state.storage.put(ROOM_KEY, room);
  }

  /** Performs a request once, however many times it arrives while its reply is remembered. */
  protected async perform(
    sessionId: string,
    id: string,
    request: MatchRequest,
  ): Promise<MatchOutcome> {
    if (!(await this.#mayAttempt(sessionId, id, request))) {
      return rejected(appError({ _tag: "RateLimited" }));
    }
    const room = await this.load();
    const { outcome, next } = this.decide(room, sessionId, id, request);
    if (room && next) {
      await this.save(next);
      this.broadcast(next);
      const events = eventsAfter(room.match, next.match, sessionId, request);
      this.state.waitUntil(reportEvents(this.env, events));
    }
    return outcome;
  }

  /**
   * Runs without awaiting: only storage holds other requests back, so anything else awaited between
   * loading and saving would let a second command decide from the same version.
   */
  protected decide(
    room: StoredRoom | null,
    sessionId: string,
    id: string,
    request: MatchRequest,
  ): { outcome: MatchOutcome; next?: StoredRoom } {
    if (!room) {
      return {
        outcome: rejected(appError({ _tag: "MatchNotFound", matchId: this.state.id.toString() })),
      };
    }
    return decideRequest(room, sessionId, request, {
      id,
      now: Date.now(),
      allowStacked: this.env.ALLOW_STACKED_DECKS === "true",
    });
  }

  /** A request that arrives again costs nothing, also while its first copy is still being checked. */
  async #mayAttempt(sessionId: string, id: string, { type }: MatchRequest) {
    const action = limitedAction(type);
    if (!action) {
      return true;
    }
    const key = JSON.stringify([sessionId, id]);
    const attempt = this.#attempts.get(key) ?? this.#checkLimit(sessionId, id, action);
    this.#attempts.set(key, attempt);
    try {
      return await attempt;
    } finally {
      this.#attempts.delete(key);
    }
  }

  async #checkLimit(sessionId: string, id: string, action: LimitedAction) {
    return (
      hasReply(await this.load(), sessionId, id, Date.now()) ||
      (await isWithinLimit(this.env, sessionId, action))
    );
  }

  async #import(match: unknown) {
    if (await this.load()) {
      return new Response("This match already exists", { status: 409 });
    }
    await this.save(decodeRoom({ match, replies: [] }));
    return new Response(null, { status: 201 });
  }

  #openSocket() {
    const { 0: client, 1: server } = new WebSocketPair();
    this.state.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async #create(newMatch: NewMatchRequest): Promise<MatchOutcome> {
    if (await this.load()) {
      return rejected(appError({ _tag: "InvalidAction" }));
    }
    const result = Effect.runSync(Effect.result(createMatch(newMatch)));
    if (Result.isFailure(result)) {
      return rejected(result.failure);
    }
    const room = { match: result.success, replies: [] } satisfies StoredRoom;
    await this.save(room);
    this.state.waitUntil(
      reportEvents(this.env, [matchCreatedEvent(room.match, newMatch.sessionId)]),
    );
    return { accepted: { version: room.match.version } };
  }

  async #lobby(sessionId?: string) {
    const room = await this.load();
    return room && lobbyFor(room.match, sessionId);
  }

  async #presence(socket: WebSocket, event: "hello" | "ping" | "leave", sessionId?: string) {
    const previous = visitorOn(socket);
    const now = Date.now();
    socket.serializeAttachment(sessionId ? { sessionId, lastSeenAt: now } : null);
    if (event === "ping") send(socket, { type: "pong" });
    const delivery = this.#delivery(now, event, socket, previous);
    if (delivery.recipients.length) this.broadcast(await this.load(), delivery);
  }

  #delivery(
    now: number,
    event: "hello" | "ping" | "leave" | "change",
    source?: WebSocket,
    previous?: typeof Visitor.Type | null,
  ) {
    const sockets: WebSocket[] = [];
    const visitors: (typeof Visitor.Type)[] = [];
    for (const socket of this.state.getWebSockets()) {
      const visitor = visitorOn(socket);
      if (!visitor) continue;
      sockets.push(socket);
      visitors.push(visitor);
    }
    const index = source ? sockets.indexOf(source) : -1;
    const plan = presence(visitors, now, event, index < 0 ? undefined : index, previous);
    for (const i of plan.silent) dismiss(sockets[i], NO_HEARTBEAT, "no heartbeat");
    return { sockets, visitors, recipients: plan.recipients, online: new Set(plan.online) };
  }

  protected broadcast(room: StoredRoom | null, delivery = this.#delivery(Date.now(), "change")) {
    const { sockets, visitors, recipients, online } = delivery;
    for (const i of recipients) {
      const snapshot = room && snapshotFor(room.match, visitors[i].sessionId, online);
      send(sockets[i], { type: "snapshot", snapshot });
    }
  }
}

/** Sending to a socket that is closing throws, which would keep the news from everyone after it. */
function send(socket: WebSocket, frame: (typeof ServerFrame)["Type"]) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(encodeFrame(frame));
  }
}

/** Forgets the visitor first, because a closing socket is still listed among the open ones. */
function dismiss(socket: WebSocket, code: number, reason: string) {
  socket.serializeAttachment(null);
  socket.close(code, reason);
}

function visitorOn(socket: WebSocket) {
  return decodeVisitor(socket.deserializeAttachment() ?? null);
}
