import * as Schema from "effect/Schema";

import { ActionKind, ModifierValue } from "./card-types";
import type { RoundEvent } from "./events";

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

type LatestBase = {
  actorPlayerId: RoundEvent["actorPlayerId"];
  targetPlayerId: RoundEvent["targetPlayerId"];
  playerNames: string | undefined;
};

type TryLatest = (event: RoundEvent, base: LatestBase) => LatestRoundEvent | null;

function buildLatestBase(event: RoundEvent, playerNames: string | undefined): LatestBase {
  return {
    actorPlayerId: event.actorPlayerId,
    targetPlayerId: event.targetPlayerId,
    playerNames,
  };
}

const tryCardTripletLatest: TryLatest = (event, base) => {
  if (
    event.eventType === "initial_deal" ||
    event.eventType === "hit" ||
    event.eventType === "flip3_hit"
  ) {
    return { ...base, type: event.eventType, payload: event.payload };
  }
  return null;
};

const tryNumberDrawnLatest: TryLatest = (event, base) => {
  if (event.eventType !== "number_drawn") {
    return null;
  }
  return { ...base, type: "number_drawn", payload: event.payload };
};

const tryModifierDrawnLatest: TryLatest = (event, base) => {
  if (event.eventType !== "modifier_drawn") {
    return null;
  }
  return { ...base, type: "modifier_drawn", payload: event.payload };
};

const tryEmptyPayloadBlockLatest: TryLatest = (event, base) => {
  const t = event.eventType;
  if (
    t !== "second_chance_held" &&
    t !== "second_chance_passed" &&
    t !== "second_chance_discarded" &&
    t !== "flip7" &&
    t !== "freeze_applied" &&
    t !== "stay" &&
    t !== "flip3_completed"
  ) {
    return null;
  }
  return { ...base, type: event.eventType, payload: event.payload };
};

const tryDuplicateFamilyLatest: TryLatest = (event, base) => {
  if (event.eventType !== "second_chance_used" && event.eventType !== "duplicate_bust") {
    return null;
  }
  return { ...base, type: event.eventType, payload: event.payload };
};

const tryDeferredPairLatest: TryLatest = (event, base) => {
  if (event.eventType !== "deferred_action" && event.eventType !== "pending_action") {
    return null;
  }
  return { ...base, type: event.eventType, payload: event.payload };
};

const tryFlipThreeTargetedLatest: TryLatest = (event, base) => {
  if (event.eventType !== "flip_three_targeted") {
    return null;
  }
  return { ...base, type: "flip_three_targeted", payload: event.payload };
};

const tryRoundScoredLatest: TryLatest = (event, base) => {
  if (event.eventType !== "round_scored") {
    return null;
  }
  return { ...base, type: "round_scored", payload: event.payload };
};

const latestAttempts: readonly TryLatest[] = [
  tryCardTripletLatest,
  tryNumberDrawnLatest,
  tryModifierDrawnLatest,
  tryEmptyPayloadBlockLatest,
  tryDuplicateFamilyLatest,
  tryDeferredPairLatest,
  tryFlipThreeTargetedLatest,
  tryRoundScoredLatest,
];

export function toLatestRoundEvent(
  event: RoundEvent,
  playerNames: string | undefined,
): LatestRoundEvent {
  const base = buildLatestBase(event, playerNames);
  for (const attempt of latestAttempts) {
    const result = attempt(event, base);
    if (result !== null) {
      return result;
    }
  }
  throw new Error(`Unexpected round event for latest mapping: ${event.eventType}`);
}
