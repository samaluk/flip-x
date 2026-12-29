"use client";

import { memo, useId } from "react";
import type { ModifierCard } from "@/game/logic/card-types";
import { View } from "./view";

export type FlipXCardProps = {
  label: string;
  faceDown?: boolean;
  dealing?: boolean;
  stateAnimation?: "bust" | "stay" | null;
  className?: string;
  /** Smaller footprint for the viewer hand / narrow columns (row of cards). */
  compact?: boolean;
  /** Skip 3D flip; use for VRT — headless browsers can screenshot the wrong face with preserve-3d. */
  disableFlip3d?: boolean;
  /** Action card is pending - show pulsing glow */
  active?: boolean;
  /** Card was received from another player */
  variant?: "received";
} & (
  | { kind: "number"; numberValue: number }
  | { kind: "modifier"; modifierValue: ModifierCard["modifierValue"] }
  | { kind: "action"; actionKind: "freeze" | "flip_three" | "second_chance" }
);

export const FlipXCard = memo(function FlipXCard(props: FlipXCardProps) {
  return (
    <View
      request={{
        card: {
          card: { ...props, id: "", type: props.kind },
          display: { ...props, gradient: useId() },
        },
      }}
    />
  );
});
