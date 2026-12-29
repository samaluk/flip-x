"use client";

import { LazyMotion, domAnimation } from "motion/react";
import { useState, useEffect, useId } from "react";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { openedSections } from "@/game/client/scoreboard";
import { View } from "@/game/ui/view";

export type GameTableViewProps = {
  snapshot: MatchSnapshot;
  isPending?: boolean;
  onHit: () => void;
  onStay: () => void;
  onResolveAction: (targetPlayerId: string) => void;
  onStartNextRound: () => void;
  /**
   * Flat card faces (no CSS 3D flip). Use for headless screenshots where preserve-3d is unreliable;
   * Motion is handled separately via MotionGlobalConfig.skipAnimations in browser tests.
   */
  disableCardFlip3d?: boolean;
  /**
   * Disable layout projection on player rows. Headless element screenshots can otherwise include a
   * tall transparent tail (composited white) below real content.
   */
  freezeLaneLayout?: boolean;
};

function useSections(roundStatus: MatchSnapshot["roundStatus"]) {
  const [state, setState] = useState(() => ({
    roundStatus,
    expanded: openedSections(roundStatus),
  }));
  if (state.roundStatus !== roundStatus) {
    setState({
      roundStatus,
      expanded: openedSections(roundStatus, state.roundStatus, state.expanded),
    });
  }

  return {
    value: state.expanded,
    onValueChange: (expanded: string[]) => setState({ roundStatus, expanded }),
  };
}

export function GameTableView(props: GameTableViewProps) {
  const {
    snapshot,
    isPending = false,
    freezeLaneLayout = false,
    onHit,
    onStay,
    onStartNextRound,
  } = props;
  const scope = useId();
  const [previous, setPrevious] = useState(snapshot.players);
  useEffect(() => {
    if (previous === snapshot.players) return undefined;
    const timeout = window.setTimeout(() => setPrevious(snapshot.players), 750);
    return () => window.clearTimeout(timeout);
  }, [previous, snapshot.players]);
  const sections = useSections(snapshot.roundStatus);
  return (
    <LazyMotion features={domAnimation}>
      <View
        request={{
          table: {
            snapshot,
            busy: isPending,
            id: snapshot.matchId.slice(0, 8),
            display: {
              scope,
              frozen: freezeLaneLayout,
              flat: props.disableCardFlip3d,
              previous: previous === snapshot.players ? [] : previous,
            },
          },
        }}
        bindings={{
          selection: { sections },
          click: {
            target: props.onResolveAction,
            hit: onHit,
            stay: onStay,
            next: onStartNextRound,
          },
        }}
      />
    </LazyMotion>
  );
}
