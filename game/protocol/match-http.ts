import * as Schema from "effect/Schema";

import { Identifier, MatchOutcome, RequestEnvelope } from "./match-protocol";

export const CreateMatchBody = Schema.Struct({
  sessionId: Identifier,
  hostName: Schema.String,
  hostColorId: Schema.optionalKey(Schema.String),
});
export type CreateMatchBody = (typeof CreateMatchBody)["Type"];

export const NewMatchRequest = Schema.Struct({
  ...CreateMatchBody.fields,
  matchId: Identifier,
  lobbyCode: Schema.String,
});
export type NewMatchRequest = (typeof NewMatchRequest)["Type"];

/** A match request sent without a socket, such as joining from the home page. */
export const RequestBody = Schema.Struct({ sessionId: Identifier, ...RequestEnvelope });

/** A session can reclaim its own color. Anonymous GETs still show every occupied color. */
export const LobbyViewer = Schema.Struct({ sessionId: Identifier });

export const Lobby = Schema.Struct({
  matchId: Schema.String,
  lobbyCode: Schema.String,
  status: Schema.Literals(["setup", "in_progress"]),
  usedColorIds: Schema.Array(Schema.String),
});
export type Lobby = (typeof Lobby)["Type"];

export const CreatedMatch = Schema.Struct({
  matchId: Schema.String,
  lobbyCode: Schema.String,
  outcome: MatchOutcome,
});
