import * as Schema from "effect/Schema";

import { ActionKind, ModifierCard, NumberCard } from "./card-types";
import { LatestRoundEvent } from "./latest-round-event";

const PendingActionKind = Schema.Literals(["flip_three", "freeze"]);

const ActionCardSummary = Schema.Struct({
  label: Schema.String,
  actionKind: ActionKind,
});

const ScoreBreakdown = Schema.Struct({
  numberCardTotal: Schema.Number,
  multiplierApplied: Schema.Boolean,
  multipliedTotal: Schema.Number,
  additiveModifierTotal: Schema.Number,
  flip7Bonus: Schema.Number,
  finalRoundScore: Schema.Number,
});

const PendingAction = Schema.Struct({
  sourcePlayerId: Schema.String,
  actionKind: PendingActionKind,
  eligibleTargetIds: Schema.Array(Schema.String),
  resume: Schema.Literals(["dealing", "turns"]),
});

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
  roundStatus: Schema.Literals(["waiting", "active", "stayed", "busted", "frozen", "completed"]),
  pointsAtRisk: Schema.Number,
  numberCards: Schema.Array(NumberCard),
  modifierCards: Schema.Array(ModifierCard),
  heldActionCards: Schema.Array(ActionCardSummary),
  receivedActionCards: Schema.Array(ActionCardSummary),
  scoreBreakdown: ScoreBreakdown,
  bustCard: Schema.NullOr(NumberCard),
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
export const Permissions = Schema.Struct({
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
  pendingAction: Schema.NullOr(PendingAction),
  pendingFlip3: Schema.NullOr(PendingFlip3),
  roundStatus: Schema.NullOr(
    Schema.Literals(["dealing", "player_turns", "resolving_action", "scoring", "completed"]),
  ),
  endedBy: Schema.NullOr(Schema.Literals(["all_inactive", "flip7", "unknown"])),
  players: Schema.Array(PlayerSnapshot),
  latestEvent: Schema.NullOr(LatestRoundEvent),
  roundHistory: Schema.Array(RoundHistoryEntry),
});

export type RoundHistoryEntry = (typeof RoundHistoryEntry)["Type"];

export type MatchSnapshot = (typeof MatchSnapshot)["Type"] & {
  /** Set only on the player's own screen, until the match answers their turn. */
  readonly optimisticTurn?: { readonly action: "hit" | "stay"; readonly playerId: string };
};
