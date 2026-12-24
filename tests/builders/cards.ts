import type { ActionCard, Card, ModifierCard, NumberCard } from "@/game/logic/card-types";

export function numberCard(id: string, value: number): NumberCard {
  return {
    id,
    type: "number",
    label: String(value),
    numberValue: value,
  };
}

export function modifierCard(id: string, value: ModifierCard["modifierValue"]): ModifierCard {
  return {
    id,
    type: "modifier",
    label: value === "x2" ? "x2" : `+${value}`,
    modifierValue: value,
  };
}

export function actionCard(id: string, actionKind: ActionCard["actionKind"]): ActionCard {
  return {
    id,
    type: "action",
    label: actionKind,
    actionKind,
  };
}

export type CardFace = ActionCard["actionKind"] | number;

export function stackedDeck(faces: readonly CardFace[]): Card[] {
  return faces.map((face, index) =>
    typeof face === "number"
      ? numberCard(`card-${index}`, face)
      : actionCard(`card-${index}`, face),
  );
}
