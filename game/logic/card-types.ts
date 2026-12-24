import * as Schema from "effect/Schema";

export const ActionKind = Schema.Literals(["flip_three", "freeze", "second_chance"]);
export type ActionKind = (typeof ActionKind)["Type"];

export const NumberCard = Schema.Struct({
  id: Schema.String,
  type: Schema.Literal("number"),
  label: Schema.String,
  numberValue: Schema.Number,
});
export type NumberCard = (typeof NumberCard)["Type"];

export const ModifierValue = Schema.Union([
  Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(2), Schema.isMultipleOf(2)),
  Schema.Literal("x2"),
]);

export const ModifierCard = Schema.Struct({
  id: Schema.String,
  type: Schema.Literal("modifier"),
  label: Schema.String,
  modifierValue: ModifierValue,
});
export type ModifierCard = (typeof ModifierCard)["Type"];
export type ModifierValue = ModifierCard["modifierValue"];

export const ActionCard = Schema.Struct({
  id: Schema.String,
  type: Schema.Literal("action"),
  label: Schema.String,
  actionKind: ActionKind,
});
export type ActionCard = (typeof ActionCard)["Type"];

const PlayableNumberCard = NumberCard.mapFields((fields) => ({
  ...fields,
  numberValue: Schema.Number.check(Schema.isInt(), Schema.isBetween({ minimum: 0, maximum: 1000 })),
}));
export const PlayableCard = Schema.Union([PlayableNumberCard, ModifierCard, ActionCard]);

export const CardValue = Schema.Union([NumberCard, ModifierCard, ActionCard]);
export type Card = (typeof CardValue)["Type"];
