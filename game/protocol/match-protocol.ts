import * as Schema from "effect/Schema";

import { DeterministicStartOptions } from "../logic/deterministic-start";
import { MatchSnapshot } from "../logic/match-snapshot";
import { AppErrorSchema } from "../../shared/lib/errors/domain";

export const Identifier = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(128));
const ExpectedVersion = { expectedVersion: Schema.Number };

const NewRound = {
  ...ExpectedVersion,
  /** Only accepted where stacked decks are allowed: local and test Workers. */
  deterministicStart: Schema.optionalKey(DeterministicStartOptions),
};

const MatchRequest = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("JOIN"),
    playerName: Schema.String,
    playerColorId: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal("UPDATE_SETTINGS"),
    ...ExpectedVersion,
    patch: Schema.Struct({
      targetScore: Schema.optionalKey(Schema.Number),
      maxNumberCardValue: Schema.optionalKey(Schema.Number),
    }),
  }),
  Schema.Struct({ type: Schema.Literal("START_MATCH"), ...NewRound }),
  Schema.Struct({ type: Schema.Literal("START_NEXT_ROUND"), ...NewRound }),
  Schema.Struct({
    type: Schema.Literal("TAKE_TURN"),
    ...ExpectedVersion,
    action: Schema.Literals(["hit", "stay"]),
  }),
  Schema.Struct({
    type: Schema.Literal("RESOLVE_ACTION"),
    ...ExpectedVersion,
    targetPlayerId: Schema.String,
  }),
]);
export type MatchRequest = (typeof MatchRequest)["Type"];

/** `id` stays the same when a request is sent again, so the match performs it at most once. */
export const RequestEnvelope = { id: Identifier, request: MatchRequest };

export const ClientFrame = Schema.Union([
  Schema.Struct({ type: Schema.Literal("hello"), sessionId: Identifier }),
  Schema.Struct({ type: Schema.Literal("request"), ...RequestEnvelope }),
  Schema.Struct({ type: Schema.Literal("ping") }),
]);
export type ClientFrame = (typeof ClientFrame)["Type"];

export const MatchOutcome = Schema.Union([
  Schema.Struct({ accepted: Schema.Struct({ version: Schema.Number }) }),
  Schema.Struct({ rejected: AppErrorSchema }),
]);
export type MatchOutcome = (typeof MatchOutcome)["Type"];

export const ServerFrame = Schema.Union([
  /** The whole match as this player may see it, or null when there is no such match. */
  Schema.Struct({ type: Schema.Literal("snapshot"), snapshot: Schema.NullOr(MatchSnapshot) }),
  Schema.Struct({ type: Schema.Literal("reply"), id: Schema.String, outcome: MatchOutcome }),
  Schema.Struct({ type: Schema.Literal("pong") }),
]);

/** How often a client proves it is there, and how long the match believes it without proof. */
export const HEARTBEAT_MS = 10_000;
export const PRESENCE_TIMEOUT_MS = 25_000;
