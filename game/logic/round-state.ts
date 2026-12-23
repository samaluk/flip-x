import * as Schema from "effect/Schema";

import { ActionCard, CardValue, ModifierCard, NumberCard } from "./card-types";

const PendingAction = Schema.Struct({
  sourcePlayerId: Schema.String,
  actionKind: Schema.Literals(["flip_three", "freeze"]),
  eligibleTargetIds: Schema.Array(Schema.String),
  resume: Schema.Literals(["dealing", "turns"]),
});
export type PendingAction = (typeof PendingAction)["Type"];

const PendingFlip3 = Schema.Struct({
  sourcePlayerId: Schema.String,
  targetPlayerId: Schema.String,
  cardsRemaining: Schema.Number,
  deferredActionCards: Schema.Array(ActionCard),
});

export const PlayerRoundState = Schema.Struct({
  playerId: Schema.String,
  status: Schema.Literals(["waiting", "active", "stayed", "busted", "frozen", "completed"]),
  numberCards: Schema.Array(NumberCard),
  modifierCards: Schema.Array(ModifierCard),
  heldActionCards: Schema.Array(ActionCard),
  receivedActionCards: Schema.Array(ActionCard),
  roundScore: Schema.Number,
  pointsAtRisk: Schema.Number,
  hasFlip7: Schema.Boolean,
  bustCard: Schema.NullOr(NumberCard),
});
export type PlayerRoundState = (typeof PlayerRoundState)["Type"];

export const RoundRuntime = Schema.Struct({
  phase: Schema.Literals(["dealing", "player_turns", "resolving_action", "scoring", "completed"]),
  roundNumber: Schema.Number,
  dealerSeat: Schema.Number,
  drawPile: Schema.Array(CardValue),
  discardPile: Schema.Array(CardValue),
  openingSeatIndex: Schema.Number,
  turnSeatIndex: Schema.Number,
  activePlayerId: Schema.NullOr(Schema.String),
  endedBy: Schema.Literals(["all_inactive", "flip7", "unknown"]),
  pendingAction: Schema.NullOr(PendingAction),
  pendingFlip3: Schema.NullOr(PendingFlip3),
  setAsideCardIds: Schema.Array(Schema.String),
});
export type RoundRuntime = (typeof RoundRuntime)["Type"];

export const ScoreBreakdown = Schema.Struct({
  numberCardTotal: Schema.Number,
  multiplierApplied: Schema.Boolean,
  multipliedTotal: Schema.Number,
  additiveModifierTotal: Schema.Number,
  flip7Bonus: Schema.Number,
  finalRoundScore: Schema.Number,
});
export type ScoreBreakdown = (typeof ScoreBreakdown)["Type"];

export function createDefaultPlayerRoundState(playerId: string): PlayerRoundState {
  return {
    playerId,
    status: "waiting",
    numberCards: [],
    modifierCards: [],
    heldActionCards: [],
    receivedActionCards: [],
    roundScore: 0,
    pointsAtRisk: 0,
    hasFlip7: false,
    bustCard: null,
  };
}
