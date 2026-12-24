import * as Schema from "effect/Schema";

import { PlayerRoundState, RoundRuntime } from "./round-state";

const SeatedPlayer = Schema.Struct({
  playerId: Schema.String,
  /** The secret that proves a request comes from this player. It never leaves the server. */
  sessionId: Schema.String,
  displayName: Schema.String,
  colorId: Schema.optionalKey(Schema.String),
  seatIndex: Schema.Number,
  totalScore: Schema.Number,
});
export type SeatedPlayer = (typeof SeatedPlayer)["Type"];

const LatestEvent = Schema.Struct({
  eventType: Schema.String,
  actorPlayerId: Schema.NullOr(Schema.String),
  targetPlayerId: Schema.NullOr(Schema.String),
  payload: Schema.Unknown,
});

const CompletedRound = Schema.Struct({
  roundNumber: Schema.Number,
  scores: Schema.Record(Schema.String, Schema.Number),
});

/** Everything one match needs to continue, including the draw pile that players must not see. */
export const MatchState = Schema.Struct({
  matchId: Schema.String,
  lobbyCode: Schema.String,
  status: Schema.Literals(["setup", "in_progress", "completed"]),
  version: Schema.Number,
  targetScore: Schema.Number,
  maxNumberCardValue: Schema.Number,
  currentRoundNumber: Schema.Number,
  dealerSeat: Schema.Number,
  hostPlayerId: Schema.NullOr(Schema.String),
  winnerPlayerId: Schema.NullOr(Schema.String),
  players: Schema.Array(SeatedPlayer),
  round: Schema.NullOr(RoundRuntime),
  hands: Schema.Array(PlayerRoundState),
  latestEvent: Schema.NullOr(LatestEvent),
  completedRounds: Schema.Array(CompletedRound),
});
export type MatchState = (typeof MatchState)["Type"];
