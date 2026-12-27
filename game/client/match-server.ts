import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { joinRequest } from "./screen";
import { CreatedMatch, type CreateMatchBody, Lobby } from "@/game/protocol/match-http";
import { MatchOutcome } from "@/game/protocol/match-protocol";
import { type AppError, lobbyNotFound } from "@/shared/lib/errors/domain";

// oxlint-disable-next-line typescript/no-non-null-assertion -- the build requires this variable
export const MATCH_SERVER_URL = process.env.NEXT_PUBLIC_MATCH_SERVER_URL!;

const decodeCreated = Schema.decodeUnknownSync(CreatedMatch);
const decodeOutcome = Schema.decodeUnknownSync(MatchOutcome);
const decodeLobby = Schema.decodeUnknownSync(Schema.NullOr(Lobby));

export type JoinedMatch = Result.Result<{ matchId: string }, AppError>;

async function call(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(new URL(path, MATCH_SERVER_URL), init);
  if (!response.ok) {
    throw new Error(`Match server answered ${response.status}`);
  }
  return await response.json();
}

const post = (path: string, body: unknown) =>
  call(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const joined = (matchId: string, outcome: MatchOutcome): JoinedMatch =>
  "accepted" in outcome ? Result.succeed({ matchId }) : Result.fail(outcome.rejected);

export async function createMatch(match: CreateMatchBody): Promise<JoinedMatch> {
  const { matchId, outcome } = decodeCreated(await post("/matches", match));
  return joined(matchId, outcome);
}

export async function findLobby(
  lobbyCode: string,
  sessionId: string,
  signal?: AbortSignal,
): Promise<Lobby | null> {
  return decodeLobby(
    await call(`/lobbies/${encodeURIComponent(lobbyCode)}`, {
      method: "POST",
      body: JSON.stringify({ sessionId }),
      signal,
    }),
  );
}

export type JoinByCode = {
  sessionId: string;
  lobbyCode: string;
  playerName: string;
  playerColorId: string;
};

export async function joinByCode({
  sessionId,
  lobbyCode,
  ...player
}: JoinByCode): Promise<JoinedMatch> {
  const lobby = await findLobby(lobbyCode, sessionId);
  if (!lobby) {
    return Result.fail(lobbyNotFound());
  }
  const request = joinRequest(player.playerName, player.playerColorId);
  const outcome = await post(`/matches/${lobby.matchId}/requests`, {
    sessionId,
    id: crypto.randomUUID(),
    request,
  });
  return joined(lobby.matchId, decodeOutcome(outcome));
}
