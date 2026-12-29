import * as Schema from "effect/Schema";

import { ActionCard } from "./card-types";
import { PlayerRoundState, RoundRuntime, ScoreBreakdown } from "./round-state";
import { LatestRoundEvent } from "./latest-round-event";

const ActionCardSummary = ActionCard.mapFields(({ label, actionKind }) => ({ label, actionKind }));
const { pendingAction, phase, endedBy } = RoundRuntime.fields;
const { status, pointsAtRisk, numberCards, modifierCards, bustCard } = PlayerRoundState.fields;

const PendingFlip3 = Schema.Struct({
  sourcePlayerId: Schema.String,
  targetPlayerId: Schema.String,
  cardsRemaining: Schema.Number,
  deferredActionCards: Schema.Array(ActionCardSummary),
});

const PlayerSnapshot = Schema.Struct({
  playerId: Schema.String,
  displayName: Schema.String,
  colorId: Schema.optional(Schema.String),
  seatIndex: Schema.Number,
  totalScore: Schema.Number,
  isOnline: Schema.Boolean,
  roundStatus: status,
  pointsAtRisk,
  numberCards,
  modifierCards,
  heldActionCards: Schema.Array(ActionCardSummary),
  receivedActionCards: Schema.Array(ActionCardSummary),
  scoreBreakdown: ScoreBreakdown,
  bustCard,
});

const RoundHistoryEntry = Schema.Struct({
  roundNumber: Schema.Number,
  phase: Schema.Literals(["completed", "projected"]),
  isCurrentRound: Schema.Boolean,
  scores: Schema.Array(
    Schema.Struct({
      playerId: Schema.String,
      roundScore: Schema.Number,
      totalScore: Schema.Number,
      pointsToTarget: Schema.Number,
      reachedTarget: Schema.Boolean,
    }),
  ),
});

const GameSettingsSnapshot = Schema.Struct({
  targetScore: Schema.Number,
  maxNumberCardValue: Schema.Number,
  numberCardRange: Schema.Struct({
    min: Schema.Literal(0),
    max: Schema.Number,
  }),
  modifierRange: Schema.Struct({
    min: Schema.Literal(2),
    max: Schema.Number,
    includesX2: Schema.Literal(true),
  }),
  modeLabel: Schema.String,
});

export const Rejection = Schema.Literals([
  "MatchNotFound",
  "InvalidTurn",
  "InvalidAction",
  "InvalidTarget",
  "DeckExhausted",
  "InvalidHostName",
  "InvalidGameSettings",
  "InvalidPlayerName",
  "NameAlreadyTaken",
  "InvalidPlayerColor",
  "PlayerColorAlreadyTaken",
  "NotHost",
  "InsufficientPlayers",
  "PlayerNotJoined",
  "InvalidMatchState",
  "StaleGameState",
]);
const Permission = Schema.NullOr(Rejection);
const Permissions = Schema.Struct({
  join: Permission,
  updateSettings: Permission,
  startMatch: Permission,
  startNextRound: Permission,
  hit: Permission,
  stay: Permission,
  resolveAction: Permission,
  targets: Schema.Array(Schema.String),
});

export const MatchSnapshot = Schema.Struct({
  permissions: Schema.optionalKey(Permissions),
  matchId: Schema.String,
  lobbyCode: Schema.optional(Schema.String),
  isHost: Schema.optional(Schema.Boolean),
  status: Schema.Literals(["setup", "in_progress", "completed"]),
  version: Schema.Number,
  targetScore: Schema.Number,
  settings: GameSettingsSnapshot,
  currentRoundNumber: Schema.Number,
  dealerSeat: Schema.Number,
  viewerPlayerId: Schema.NullOr(Schema.String),
  winnerPlayerId: Schema.optional(Schema.String),
  activePlayerId: Schema.NullOr(Schema.String),
  pendingAction,
  pendingFlip3: Schema.NullOr(PendingFlip3),
  roundStatus: Schema.NullOr(phase),
  endedBy: Schema.NullOr(endedBy),
  players: Schema.Array(PlayerSnapshot),
  latestEvent: Schema.NullOr(LatestRoundEvent),
  roundHistory: Schema.Array(RoundHistoryEntry),
});

export type RoundHistoryEntry = (typeof RoundHistoryEntry)["Type"];

export type MatchSnapshot = (typeof MatchSnapshot)["Type"] & {
  /** Set only on the player's own screen, until the match answers their turn. */
  readonly optimisticTurn?: { readonly action: "hit" | "stay"; readonly playerId: string };
};
