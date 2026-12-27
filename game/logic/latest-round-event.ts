import * as Schema from "effect/Schema";

import { ActionKind, ModifierValue } from "./card-types";

const about = {
  actorPlayerId: Schema.optional(Schema.NullOr(Schema.String)),
  targetPlayerId: Schema.optional(Schema.NullOr(Schema.String)),
  playerNames: Schema.optional(Schema.String),
};

const DrawnCard = Schema.Union([
  Schema.Struct({ cardKind: Schema.Literal("number"), numberValue: Schema.Number }),
  Schema.Struct({ cardKind: Schema.Literal("modifier"), modifierValue: ModifierValue }),
  Schema.Struct({ cardKind: Schema.Literal("action"), actionKind: ActionKind }),
]);

export const LatestRoundEvent = Schema.Union([
  Schema.Struct({
    type: Schema.Literals(["initial_deal", "hit", "flip3_hit"]),
    payload: DrawnCard,
    ...about,
  }),
  Schema.Struct({
    type: Schema.Literal("number_drawn"),
    payload: Schema.Struct({ numberValue: Schema.Number }),
    ...about,
  }),
  Schema.Struct({
    type: Schema.Literal("modifier_drawn"),
    payload: Schema.Struct({ modifierValue: ModifierValue }),
    ...about,
  }),
  Schema.Struct({
    type: Schema.Literals([
      "second_chance_held",
      "second_chance_passed",
      "second_chance_discarded",
      "flip7",
      "freeze_applied",
      "stay",
      "flip3_completed",
    ]),
    payload: Schema.Record(Schema.String, Schema.Never),
    ...about,
  }),
  Schema.Struct({
    type: Schema.Literals(["second_chance_used", "duplicate_bust"]),
    payload: Schema.Struct({ duplicate: Schema.Number }),
    ...about,
  }),
  Schema.Struct({
    type: Schema.Literals(["deferred_action", "pending_action"]),
    payload: Schema.Struct({ actionKind: ActionKind }),
    ...about,
  }),
  Schema.Struct({
    type: Schema.Literal("flip_three_targeted"),
    payload: Schema.Struct({ cardsRemaining: Schema.Number }),
    ...about,
  }),
  Schema.Struct({
    type: Schema.Literal("round_scored"),
    payload: Schema.Struct({ finalRoundScore: Schema.Number }),
    ...about,
  }),
]);
export type LatestRoundEvent = (typeof LatestRoundEvent)["Type"];
