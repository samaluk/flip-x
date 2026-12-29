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

function event<K extends Schema.Top, P extends Schema.Top>(kind: K, payload: P) {
  return {
    stored: Schema.Struct({
      eventType: kind,
      actorPlayerId: Schema.NullOr(Schema.String),
      targetPlayerId: Schema.NullOr(Schema.String),
      payload,
    }),
    latest: Schema.Struct({ type: kind, payload, ...about }),
  };
}

const events = [
  event(Schema.Literals(["initial_deal", "hit", "flip3_hit"]), DrawnCard),
  event(Schema.Literal("number_drawn"), Schema.Struct({ numberValue: Schema.Number })),
  event(Schema.Literal("modifier_drawn"), Schema.Struct({ modifierValue: ModifierValue })),
  event(
    Schema.Literals([
      "second_chance_held",
      "second_chance_passed",
      "second_chance_discarded",
      "flip7",
      "freeze_applied",
      "stay",
      "flip3_completed",
    ]),
    Schema.Record(Schema.String, Schema.Never),
  ),
  event(
    Schema.Literals(["second_chance_used", "duplicate_bust"]),
    Schema.Struct({ duplicate: Schema.Number }),
  ),
  event(
    Schema.Literals(["deferred_action", "pending_action"]),
    Schema.Struct({ actionKind: ActionKind }),
  ),
  event(Schema.Literal("flip_three_targeted"), Schema.Struct({ cardsRemaining: Schema.Number })),
  event(Schema.Literal("round_scored"), Schema.Struct({ finalRoundScore: Schema.Number })),
];
export const RoundEvent = Schema.Union(events.map((e) => e.stored));
export type RoundEvent = typeof RoundEvent.Type;
export const LatestRoundEvent = Schema.Union(events.map((e) => e.latest));
export type LatestRoundEvent = (typeof LatestRoundEvent)["Type"];
