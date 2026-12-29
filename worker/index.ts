import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { MatchState } from "../game/logic/match-state";
import {
  CreatedMatch,
  CreateMatchBody,
  Lobby,
  LobbyViewer,
  RequestBody,
} from "../game/protocol/match-http";
import { MatchOutcome } from "../game/protocol/match-protocol";
import { appError } from "../game/logic/failure";
import { readLobbyCode } from "../game/logic/lobby-code";
import { reserve } from "../game/application/delivery";
import type { Env } from "./env";
import { isWithinLimit } from "./session-limits";

export { LobbyCode } from "./lobby-code";
export { MatchRoom } from "./match-room";
export { SessionLimits } from "./session-limits";

const MATCH_PATH = /^\/matches\/([\w:-]{1,64})\/(socket|requests|import)$/;
const LOBBY_PATH = /^\/lobbies\/([^/]+)$/;

// Requests carry their session in the body, never in cookies, so any page may call this.
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type",
  "access-control-allow-methods": "GET, POST",
  "access-control-max-age": "86400",
};

const decodeCreate = Schema.decodeUnknownResult(Schema.fromJsonString(CreateMatchBody));
const decodeRequest = Schema.decodeUnknownResult(Schema.fromJsonString(RequestBody));
const decodeMatchState = Schema.decodeUnknownResult(Schema.fromJsonString(MatchState));
const decodeOutcome = Schema.decodeUnknownSync(MatchOutcome);
const decodeViewer = Schema.decodeUnknownResult(Schema.fromJsonString(LobbyViewer));
const decodeLobby = Schema.decodeUnknownSync(Schema.NullOr(Lobby));
const encodeOutcome = Schema.encodeSync(MatchOutcome);
const encodeCreated = Schema.encodeSync(CreatedMatch);
const ClaimReply = Schema.Struct({ claimed: Schema.Boolean });
const CodeOwner = Schema.Struct({ matchId: Schema.NullOr(Schema.String) });

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

const roomFor = (env: Env, matchId: string) =>
  env.MATCH_ROOMS.get(env.MATCH_ROOMS.idFromName(matchId));
const codeFor = (env: Env, code: string) => env.LOBBY_CODES.get(env.LOBBY_CODES.idFromName(code));

async function claim(env: Env, code: string, matchId: string) {
  const response = await codeFor(env, code).fetch("https://lobby/", {
    method: "PUT",
    body: matchId,
  });
  return Schema.decodeUnknownSync(ClaimReply)(await response.json()).claimed;
}

/**
 * Copies one match from Convex, keeping its id and lobby code. Repeating it only claims the code
 * again. The answer says so when a newer match already has that code.
 */
async function importMatch(request: Request, matchId: string, env: Env) {
  if (!env.IMPORT_TOKEN || request.headers.get("authorization") !== `Bearer ${env.IMPORT_TOKEN}`) {
    return reply({ error: "not found" }, 404);
  }
  const body = await request.text();
  const match = decodeMatchState(body);
  if (Result.isFailure(match) || match.success.matchId !== matchId) {
    return reply({ error: "unreadable match" }, 400);
  }
  const { status } = await roomFor(env, matchId).fetch("https://room/import", {
    method: "POST",
    body,
  });
  const hasLobbyCode = await claim(env, match.success.lobbyCode, matchId);
  return reply({ imported: status === 201, hasLobbyCode }, status);
}

async function createMatch(request: Request, env: Env) {
  const body = decodeCreate(await request.text());
  if (Result.isFailure(body)) {
    return reply({ error: "unreadable request" }, 400);
  }
  const matchId = crypto.randomUUID();
  let plan = reserve(await isWithinLimit(env, body.success.sessionId, "createMatch"));
  while (plan.step === "claim") {
    plan = reserve(await claim(env, plan.code, matchId), plan);
  }
  const lobbyCode = plan.code;
  if (plan.step !== "create") {
    const rejected =
      plan.step === "limited"
        ? appError({ _tag: "RateLimited" })
        : appError({ _tag: "LobbyCodeUnavailable" });
    return reply(encodeCreated({ matchId, lobbyCode, outcome: { rejected } }));
  }
  const response = await roomFor(env, matchId).fetch("https://room/", {
    method: "PUT",
    body: JSON.stringify({ ...body.success, matchId, lobbyCode }),
  });
  const outcome = decodeOutcome(await response.json());
  if (reserve("accepted" in outcome, plan).step === "release") {
    await codeFor(env, lobbyCode).fetch("https://lobby/", { method: "DELETE" });
  }
  return reply(encodeCreated({ matchId, lobbyCode, outcome }));
}

async function findLobby(rawCode: string, request: Request, env: Env) {
  const { normalized: code, valid } = readLobbyCode(decodeURIComponent(rawCode));
  if (!valid) {
    return reply(null);
  }
  let viewer: RequestInit | undefined;
  if (request.method === "POST") {
    const body = decodeViewer(await request.text());
    if (Result.isFailure(body)) return reply({ error: "unreadable request" }, 400);
    viewer = { method: "POST", body: JSON.stringify(body.success) };
  }
  const owner = await codeFor(env, code).fetch("https://lobby/");
  const { matchId } = Schema.decodeUnknownSync(CodeOwner)(await owner.json());
  if (!matchId) {
    return reply(null);
  }
  const lobby = await roomFor(env, matchId).fetch("https://room/lobby", viewer);
  return reply(decodeLobby(await lobby.json()));
}

async function sendRequest(request: Request, matchId: string, env: Env) {
  const text = await request.text();
  if (Result.isFailure(decodeRequest(text))) {
    return reply({ error: "unreadable request" }, 400);
  }
  const response = await roomFor(env, matchId).fetch("https://room/", {
    method: "POST",
    body: text,
  });
  return reply(encodeOutcome(decodeOutcome(await response.json())));
}

function reachMatch(request: Request, matchId: string, endpoint: string, env: Env) {
  if (endpoint === "requests" && request.method === "POST") {
    return sendRequest(request, matchId, env);
  }
  if (endpoint === "import" && request.method === "POST") {
    return importMatch(request, matchId, env);
  }
  if (endpoint === "socket" && request.headers.get("upgrade") === "websocket") {
    return roomFor(env, matchId).fetch(request);
  }
  return reply({ error: "not found" }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }
    if (request.method === "POST" && pathname === "/matches") {
      return await createMatch(request, env);
    }
    const [, matchId, endpoint] = MATCH_PATH.exec(pathname) ?? [];
    if (matchId && endpoint) {
      return await reachMatch(request, matchId, endpoint, env);
    }
    const [, code] = LOBBY_PATH.exec(pathname) ?? [];
    return code ? await findLobby(code, request, env) : reply({ error: "not found" }, 404);
  },
};
