"use client";

import { memo, useId } from "react";
import { arePlayerLanePropsEqual, type PlayerLaneProps } from "./player-lane-compare";
import { renderHand } from "@/game/client/hand";
import { usePlayerLaneAnimations } from "./player-lane-animations";
import { View } from "./view";

export const PlayerLane = memo(function PlayerLane(props: PlayerLaneProps) {
  const { player, onSelectTarget, ...opts } = props;
  const hand = renderHand(props);
  const dealing = usePlayerLaneAnimations(hand.cards);
  return (
    <View
      request={{
        playerLane: {
          player,
          opts: { ...opts, scope: useId() },
          hand,
          dealing: [...dealing],
          interactive: !!onSelectTarget,
        },
      }}
      bindings={{ click: onSelectTarget ? { target: onSelectTarget } : undefined }}
    />
  );
}, arePlayerLanePropsEqual);
