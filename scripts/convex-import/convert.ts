import * as Schema from "effect/Schema";

import { ActionCard, CardValue, ModifierCard, NumberCard } from "../../game/logic/card-types";
import { settingsEditor } from "../../game/logic/game-settings";
import { RoundEvent } from "../../game/logic/latest-round-event";
import type { MatchState } from "../../game/logic/match-state";

const optional = Schema.optionalKey;

const PendingAction = Schema.Struct({
  sourcePlayerId: Schema.String,
  actionKind: Schema.Literals(["flip_three", "freeze"]),
  eligibleTargetIds: Schema.Array(Schema.String),
  resume: Schema.Literals(["dealing", "turns"]),
});

const PendingFlip3 = Schema.Struct({
  sourcePlayerId: Schema.String,
  targetPlayerId: Schema.String,
  cardsRemaining: Schema.Number,
  deferredActionCards: Schema.Array(ActionCard),
});

/** The Convex tables a match is spread over, as `npx convex export` writes their rows. */
export const ConvexTables = Schema.Struct({
  matches: Schema.Array(
    Schema.Struct({
      _id: Schema.String,
      status: Schema.Literals(["setup", "in_progress", "completed"]),
      lobbyCode: Schema.String,
      hostPlayerId: optional(Schema.String),
      targetScore: Schema.Number,
      maxNumberCardValue: optional(Schema.Number),
      currentRoundNumber: Schema.Number,
      dealerSeat: Schema.Number,
      version: Schema.Number,
      winnerPlayerId: optional(Schema.String),
    }),
  ),
  players: Schema.Array(
    Schema.Struct({
      _id: Schema.String,
      matchId: Schema.String,
      displayName: Schema.String,
      colorId: optional(Schema.String),
      seatIndex: Schema.Number,
      totalScore: Schema.Number,
    }),
  ),
  playerSessions: Schema.Array(
    Schema.Struct({ sessionId: Schema.String, playerId: Schema.String }),
  ),
  rounds: Schema.Array(
    Schema.Struct({
      _id: Schema.String,
      matchId: Schema.String,
      roundNumber: Schema.Number,
      phase: Schema.Literals([
        "dealing",
        "player_turns",
        "resolving_action",
        "scoring",
        "completed",
      ]),
      dealerSeat: Schema.Number,
      activePlayerId: optional(Schema.String),
      drawPile: Schema.Array(CardValue),
      discardPile: Schema.Array(CardValue),
      openingSeatIndex: Schema.Number,
      turnSeatIndex: Schema.Number,
      endedBy: Schema.Literals(["all_inactive", "flip7", "unknown"]),
      pendingAction: optional(PendingAction),
      pendingFlip3: optional(PendingFlip3),
      setAsideCardIds: optional(Schema.Array(Schema.String)),
    }),
  ),
  roundPlayerStates: Schema.Array(
    Schema.Struct({
      roundId: Schema.String,
      playerId: Schema.String,
      status: Schema.Literals(["waiting", "active", "stayed", "busted", "frozen", "completed"]),
      numberCards: Schema.Array(NumberCard),
      modifierCards: Schema.Array(ModifierCard),
      heldActionCards: Schema.Array(ActionCard),
      receivedActionCards: Schema.Array(ActionCard),
      roundScore: Schema.Number,
      pointsAtRisk: Schema.Number,
      hasFlip7: Schema.Boolean,
      bustCard: optional(NumberCard),
    }),
  ),
  roundEvents: Schema.Array(
    Schema.Struct({
      roundId: Schema.String,
      sequence: Schema.Number,
      eventType: Schema.String,
      actorPlayerId: optional(Schema.String),
      targetPlayerId: optional(Schema.String),
      payload: Schema.Unknown,
    }),
  ),
  scoreBreakdowns: Schema.Array(
    Schema.Struct({
      roundId: Schema.String,
      playerId: Schema.String,
      finalRoundScore: Schema.Number,
    }),
  ),
});
export type ConvexTables = (typeof ConvexTables)["Type"];
export type ConvexMatch = ConvexTables["matches"][number];
type ConvexRound = ConvexTables["rounds"][number];

const byNumber = (left: ConvexRound, right: ConvexRound) => left.roundNumber - right.roundNumber;

function roundState(round: ConvexRound): NonNullable<MatchState["round"]> {
  return {
    phase: round.phase,
    roundNumber: round.roundNumber,
    dealerSeat: round.dealerSeat,
    drawPile: round.drawPile,
    discardPile: round.discardPile,
    openingSeatIndex: round.openingSeatIndex,
    turnSeatIndex: round.turnSeatIndex,
    activePlayerId: round.activePlayerId ?? null,
    endedBy: round.endedBy,
    pendingAction: round.pendingAction ?? null,
    pendingFlip3: round.pendingFlip3 ?? null,
    setAsideCardIds: round.setAsideCardIds ?? [],
  };
}

function latestEventOf(tables: ConvexTables, round: ConvexRound): MatchState["latestEvent"] {
  const [latest] = tables.roundEvents
    .filter((event) => event.roundId === round._id)
    .toSorted((left, right) => right.sequence - left.sequence);
  return latest
    ? Schema.decodeUnknownSync(RoundEvent)({
        eventType: latest.eventType,
        actorPlayerId: latest.actorPlayerId ?? null,
        targetPlayerId: latest.targetPlayerId ?? null,
        payload: latest.payload,
      })
    : null;
}

function handsIn(tables: ConvexTables, round: ConvexRound): MatchState["hands"] {
  return tables.roundPlayerStates
    .filter((hand) => hand.roundId === round._id)
    .map(({ roundId: _roundId, bustCard, ...hand }) => ({ ...hand, bustCard: bustCard ?? null }));
}

function completedRound(tables: ConvexTables, round: ConvexRound) {
  const scores = tables.scoreBreakdowns.filter((score) => score.roundId === round._id);
  return {
    roundNumber: round.roundNumber,
    scores: Object.fromEntries(scores.map((score) => [score.playerId, score.finalRoundScore])),
  };
}

/** One match from its Convex rows. Players keep their seat because the browser keeps its session. */
export function convertMatch(tables: ConvexTables, match: ConvexMatch): MatchState {
  const sessions = new Map(tables.playerSessions.map((row) => [row.playerId, row.sessionId]));
  const rounds = tables.rounds.filter((round) => round.matchId === match._id).toSorted(byNumber);
  const latestRound = rounds.at(-1);
  return {
    matchId: match._id,
    lobbyCode: match.lobbyCode,
    status: match.status,
    version: match.version,
    targetScore: match.targetScore,
    maxNumberCardValue: match.maxNumberCardValue ?? settingsEditor(0).defaultMax,
    currentRoundNumber: match.currentRoundNumber,
    dealerSeat: match.dealerSeat,
    hostPlayerId: match.hostPlayerId ?? null,
    winnerPlayerId: match.winnerPlayerId ?? null,
    players: tables.players
      .filter((player) => player.matchId === match._id)
      .toSorted((left, right) => left.seatIndex - right.seatIndex)
      .map(({ _id: playerId, matchId: _matchId, ...player }) => ({
        ...player,
        playerId,
        // why: Convex forgets a seat once its player joins another match. Nobody may guess their way in.
        sessionId: sessions.get(playerId) ?? crypto.randomUUID(),
      })),
    round: latestRound ? roundState(latestRound) : null,
    hands: latestRound ? handsIn(tables, latestRound) : [],
    latestEvent: latestRound ? latestEventOf(tables, latestRound) : null,
    completedRounds: rounds
      .filter((round) => round.phase === "completed")
      .map((round) => completedRound(tables, round)),
  };
}
