"use client";
import { View } from "./view";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";

export function TurnControls({
  snapshot,
  onHit,
  onStay,
  onStartNextRound,
}: {
  snapshot: MatchSnapshot;
  onHit: () => void;
  onStay: () => void;
  onStartNextRound: () => void;
}) {
  return (
    <View
      request={{ controls: { snapshot } }}
      bindings={{ click: { hit: onHit, stay: onStay, next: onStartNextRound } }}
    />
  );
}
