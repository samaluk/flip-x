import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { eventsAfter, matchCreatedEvent } from "../game/application/match-analytics";
import {
  createMatch,
  performRequest,
  playerForSession,
  snapshotFor,
} from "../game/application/match-room";
import { MatchState } from "../game/logic/match-state";
import {
  ClientFrame,
  MatchOutcome,
  type MatchRequest,
  PRESENCE_TIMEOUT_MS,
  ServerFrame,
} from "../game/protocol/match-protocol";
import { NewMatchRequest, RequestBody } from "../game/protocol/match-http";
import { invalidAction, matchNotFound, rateLimited } from "../shared/lib/errors/domain";
import { reportEvents } from "./analytics";
import type { Env } from "./env";
import { isWithinLimit, type LimitedAction } from "./session-limits";

const ROOM_KEY = "room";
const REPLY_LIFETIME_MS = 5 * 60 * 1000;
const UNREADABLE_FRAME = 1007;
const NO_HEARTBEAT = 4000;
const NORMAL_CLOSURE = 1000;
/** What a close without a code, and one without any goodbye, are reported as. Neither may be sent. */
const NO_CODE = 1005;
const CONNECTION_LOST = 1006;
const LIMITED_REQUESTS = { JOIN: "joinMatch", START_MATCH: "startMatch" } as const;

const RecentReply = Schema.Struct({
  sessionId: Schema.String,
  id: Schema.String,
  version: Schema.Number,
  expiresAt: Schema.Number,
});

/** One stored value, so a match and the replies it already gave are always saved together. */
const StoredRoom = Schema.Struct({ match: MatchState, replies: Schema.Array(RecentReply) });
export type StoredRoom = (typeof StoredRoom)["Type"];

const Visitor = Schema.Struct({ sessionId: Schema.String, lastSeenAt: Schema.Number });
type Visitor = (typeof Visitor)["Type"];

const decodeRoom = Schema.decodeUnknownSync(StoredRoom);
const decodeVisitor = Schema.decodeUnknownSync(Schema.NullOr(Visitor));
const decodeFrame = Schema.decodeUnknownResult(Schema.fromJsonString(ClientFrame));
const encodeFrame = Schema.encodeSync(Schema.fromJsonString(ServerFrame));
const encodeOutcome = Schema.encodeSync(MatchOutcome);
const decodeNewMatch = Schema.decodeUnknownSync(NewMatchRequest);
const decodeBody = Schema.decodeUnknownSync(RequestBody);

const rejected = (error: Extract<MatchOutcome, { rejected: unknown }>["rejected"]) =>
  ({ rejected: error }) satisfies MatchOutcome;

const choosesDeck = (request: MatchRequest) =>
  "deterministicStart" in request && request.deterministicStart !== undefined;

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
    if (request.method === "POST") {
      const { sessionId, id, request: matchRequest } = decodeBody(await request.json());
      const outcome = await this.perform(sessionId, id, matchRequest);
      return Response.json(encodeOutcome(outcome));
    }
    return pathname.endsWith("/lobby")
      ? Response.json(await this.#lobby())
      : new Response(null, { status: 404 });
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
      await this.#greet(socket, frame.sessionId);
      return;
    }
    if (!visitor) {
      dismiss(socket, UNREADABLE_FRAME, "say hello first");
      return;
    }
    if (frame.type === "ping") {
      const wasAway = !isPresent(visitor);
      socket.serializeAttachment({ ...visitor, lastSeenAt: Date.now() } satisfies Visitor);
      send(socket, { type: "pong" });
      const hasDroppedSomeone = this.#dropSilentSockets();
      if (wasAway || hasDroppedSomeone) {
        this.broadcast(await this.load());
      }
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
    await this.#showDeparture(socket);
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    await this.#showDeparture(socket);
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
      return rejected(rateLimited());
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
      return { outcome: rejected(matchNotFound({ matchId: this.state.id.toString() })) };
    }
    if (choosesDeck(request) && this.env.ALLOW_STACKED_DECKS !== "true") {
      return { outcome: rejected(invalidAction()) };
    }
    const now = Date.now();
    const replies = room.replies.filter(({ expiresAt }) => expiresAt > now);
    const earlier = earlierReply(room, sessionId, id);
    if (earlier) {
      return { outcome: { accepted: { version: earlier.version } } };
    }
    const result = Effect.runSync(Effect.result(performRequest(room.match, sessionId, request)));
    if (Result.isFailure(result)) {
      return { outcome: rejected(result.failure) };
    }
    const match = result.success;
    const reply = { sessionId, id, version: match.version, expiresAt: now + REPLY_LIFETIME_MS };
    return {
      outcome: { accepted: { version: match.version } },
      next: { match, replies: [...replies, reply] },
    };
  }

  /** A request that arrives again costs nothing, also while its first copy is still being checked. */
  async #mayAttempt(sessionId: string, id: string, { type }: MatchRequest) {
    if (type !== "JOIN" && type !== "START_MATCH") {
      return true;
    }
    const key = JSON.stringify([sessionId, id]);
    const attempt =
      this.#attempts.get(key) ?? this.#checkLimit(sessionId, id, LIMITED_REQUESTS[type]);
    this.#attempts.set(key, attempt);
    try {
      return await attempt;
    } finally {
      this.#attempts.delete(key);
    }
  }

  async #checkLimit(sessionId: string, id: string, action: LimitedAction) {
    return (
      earlierReply(await this.load(), sessionId, id) !== undefined ||
      (await isWithinLimit(this.env, sessionId, action))
    );
  }

  async #showDeparture(socket: WebSocket) {
    const departing = visitorOn(socket);
    socket.serializeAttachment(null);
    const remaining = this.#visitors();
    if (
      remaining.length === 0 ||
      remaining.some((visitor) => visitor.sessionId === departing?.sessionId && isPresent(visitor))
    ) {
      return;
    }
    this.broadcast(await this.load(), remaining);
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
      return rejected(invalidAction());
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

  async #lobby() {
    const room = await this.load();
    if (!room || room.match.status === "completed") {
      return null;
    }
    const { matchId, lobbyCode, status, players } = room.match;
    const usedColorIds = players.flatMap(({ colorId }) => (colorId === undefined ? [] : [colorId]));
    return { matchId, lobbyCode, status, usedColorIds };
  }

  async #greet(socket: WebSocket, sessionId: string) {
    const wasOnline = this.#visitors().some(
      (visitor) => visitor.sessionId === sessionId && isPresent(visitor),
    );
    socket.serializeAttachment({ sessionId, lastSeenAt: Date.now() } satisfies Visitor);
    this.broadcast(await this.load(), this.#visitors(), wasOnline ? socket : undefined);
  }

  #dropSilentSockets() {
    const silent = this.state.getWebSockets().filter((socket) => {
      const visitor = visitorOn(socket);
      return visitor !== null && !isPresent(visitor);
    });
    for (const socket of silent) {
      dismiss(socket, NO_HEARTBEAT, "no heartbeat");
    }
    return silent.length > 0;
  }

  #visitors() {
    return this.state.getWebSockets().flatMap((socket) => {
      const visitor = visitorOn(socket);
      return visitor ? [{ socket, ...visitor }] : [];
    });
  }

  protected broadcast(room: StoredRoom | null, visitors = this.#visitors(), only?: WebSocket) {
    const online = new Set(
      visitors
        .filter(isPresent)
        .flatMap(({ sessionId }) =>
          room ? (playerForSession(room.match, sessionId)?.playerId ?? []) : [],
        ),
    );
    for (const { socket, sessionId } of visitors) {
      if (!only || only === socket) {
        const snapshot = room && snapshotFor(room.match, sessionId, online);
        send(socket, { type: "snapshot", snapshot });
      }
    }
  }
}

const earlierReply = (room: StoredRoom | null, sessionId: string, id: string) =>
  room?.replies.find(
    (reply) => reply.sessionId === sessionId && reply.id === id && reply.expiresAt > Date.now(),
  );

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

const isPresent = ({ lastSeenAt }: Visitor) => lastSeenAt > Date.now() - PRESENCE_TIMEOUT_MS;

function visitorOn(socket: WebSocket) {
  return decodeVisitor(socket.deserializeAttachment() ?? null);
}
