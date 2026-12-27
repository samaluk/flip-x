import * as Effect from "effect/Effect";
import * as Random from "effect/Random";
import * as Schema from "effect/Schema";

import { assertNever } from "../../shared/lib/utils";
import type { Card } from "../logic/card-types";
import { decodeRoundEvent, type RoundEvent } from "../logic/events";
import { PlayerRoundState, RoundRuntime, ScoreBreakdown } from "../logic/round-state";
import { callEngine } from "../logic/wasm-module";

const EngineMatch = Schema.Struct({
  status: Schema.Literals(["setup", "in_progress", "completed"]),
  hostPlayerId: Schema.NullOr(Schema.String),
  winnerPlayerId: Schema.NullOr(Schema.String),
  dealerSeat: Schema.Number,
  currentRoundNumber: Schema.Number,
  targetScore: Schema.Number,
  maxNumberCardValue: Schema.Number,
});

const EnginePlayer = Schema.Struct({
  playerId: Schema.String,
  seatIndex: Schema.Number,
  totalScore: Schema.Number,
});

const PlayerScores = Schema.Array(
  Schema.Struct({ playerId: Schema.String, breakdown: ScoreBreakdown }),
);

const RejectionReason = Schema.Literals([
  "MatchNotFound",
  "PlayerNotJoined",
  "NotHost",
  "InsufficientPlayers",
  "InvalidMatchState",
  "InvalidTurn",
  "InvalidAction",
  "InvalidTarget",
  "DeckExhausted",
]);

const EngineResponse = Schema.Union([
  Schema.Struct({
    accepted: Schema.Struct({
      game: EngineMatch,
      players: Schema.Array(EnginePlayer),
      hands: Schema.Array(PlayerRoundState),
      round: RoundRuntime,
      events: Schema.Array(
        Schema.Struct({
          eventType: Schema.String,
          actorPlayerId: Schema.String,
          targetPlayerId: Schema.NullOr(Schema.String),
          payload: Schema.Unknown,
        }),
      ),
      scores: Schema.NullOr(PlayerScores),
    }),
  }),
  Schema.Struct({ rejected: Schema.Struct({ reason: RejectionReason }) }),
  Schema.Struct({ scored: Schema.Struct({ scores: PlayerScores }) }),
  Schema.Struct({
    malformed: Schema.Struct({ offset: Schema.Number, expected: Schema.String }),
  }),
]);

const decodeResponse = Schema.decodeUnknownSync(EngineResponse);

export class CommandRejected extends Schema.TaggedError<CommandRejected>()("CommandRejected", {
  reason: RejectionReason,
}) {}

export type EngineCommand =
  | { type: "START_MATCH" | "START_NEXT_ROUND"; drawPile?: readonly Card[] }
  | { type: "TAKE_TURN"; action: "hit" | "stay" }
  | { type: "RESOLVE_ACTION"; targetPlayerId: string };

export type EnginePosition = {
  match: (typeof EngineMatch)["Type"];
  players: ReadonlyArray<(typeof EnginePlayer)["Type"]>;
  viewerPlayerId: string | null;
  playerStates: Record<string, PlayerRoundState>;
  round: RoundRuntime | null;
};

export type EngineOutcome = {
  match: (typeof EngineMatch)["Type"];
  players: ReadonlyArray<(typeof EnginePlayer)["Type"]>;
  playerStates: Record<string, PlayerRoundState>;
  round: RoundRuntime;
  events: RoundEvent[];
  scoreBreakdowns: Record<string, ScoreBreakdown> | null;
};

function breakdownsByPlayer(scores: (typeof PlayerScores)["Type"]) {
  return Object.fromEntries(scores.map(({ playerId, breakdown }) => [playerId, breakdown]));
}

const randomWord = Random.nextIntBetween(0, 0xffff_ffff);

function encodeCommand(command: EngineCommand) {
  switch (command.type) {
    case "START_MATCH":
      return { startMatch: { stackedDeck: command.drawPile ?? null } };
    case "START_NEXT_ROUND":
      return { startNextRound: { stackedDeck: command.drawPile ?? null } };
    case "TAKE_TURN":
      return { takeTurn: { action: command.action } };
    case "RESOLVE_ACTION":
      return { resolveAction: { targetPlayerId: command.targetPlayerId } };
    default:
      return assertNever(command);
  }
}

function unexpectedResponse(response: (typeof EngineResponse)["Type"]) {
  return new Error(`Unexpected Flip-x engine response: ${JSON.stringify(response)}`);
}

export function executeCommand(
  position: EnginePosition,
  command: EngineCommand,
): Effect.Effect<EngineOutcome, CommandRejected> {
  return Effect.gen(function* () {
    const seed = yield* Effect.all({ high: randomWord, low: randomWord });
    const response = yield* Effect.sync(() =>
      decodeResponse(
        callEngine({
          execute: {
            command: encodeCommand(command),
            game: position.match,
            players: position.players,
            viewerPlayerId: position.viewerPlayerId,
            hands: Object.values(position.playerStates),
            round: position.round,
            seed,
          },
        }),
      ),
    );
    if ("rejected" in response) {
      return yield* new CommandRejected(response.rejected);
    }
    if (!("accepted" in response)) {
      return yield* Effect.die(unexpectedResponse(response));
    }
    const { game, players, hands, round, events, scores } = response.accepted;
    return {
      match: game,
      players,
      playerStates: Object.fromEntries(hands.map((hand) => [hand.playerId, hand])),
      round,
      events: events.map(decodeRoundEvent),
      scoreBreakdowns: scores && breakdownsByPlayer(scores),
    };
  });
}

export function scoreHands(hands: readonly PlayerRoundState[]): Record<string, ScoreBreakdown> {
  const response = decodeResponse(callEngine({ score: { hands } }));
  if (!("scored" in response)) {
    throw unexpectedResponse(response);
  }
  return breakdownsByPlayer(response.scored.scores);
}
