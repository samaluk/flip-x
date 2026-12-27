"use client";

import { LazyMotion, domAnimation } from "motion/react";
import { useState } from "react";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { PlayerLane } from "@/game/ui/player-lane";
import { openedSections } from "@/game/client/scoreboard";
import { RoundHistoryTable } from "@/game/ui/round-history-table";
import { ScoreSummary } from "@/game/ui/score-summary";
import { decodeLane } from "@/game/client/screen";
import { View, type Bindings } from "@/game/ui/view";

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

function tableSlots({
  snapshot,
  disableCardFlip3d,
  onResolveAction,
}: GameTableViewProps): Bindings["slots"] {
  const { players, roundHistory, winnerPlayerId } = snapshot;
  return {
    lane: (wire) => {
      const { index, ...opts } = decodeLane(wire);
      return (
        <PlayerLane
          player={players[index]}
          {...opts}
          onSelectTarget={opts.isTargetable ? onResolveAction : undefined}
          disableCardFlip3d={disableCardFlip3d}
        />
      );
    },
    history: () => (
      <RoundHistoryTable history={roundHistory} players={players} winnerPlayerId={winnerPlayerId} />
    ),
    summary: () => <ScoreSummary players={players} />,
  };
}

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
  const sections = useSections(snapshot.roundStatus);
  return (
    <LazyMotion features={domAnimation}>
      <View
        request={{
          table: {
            snapshot,
            busy: isPending,
            id: snapshot.matchId.slice(0, 8),
            frozen: freezeLaneLayout,
          },
        }}
        bindings={{
          selection: { sections },
          slots: tableSlots(props),
          click: { hit: onHit, stay: onStay, next: onStartNextRound },
        }}
      />
    </LazyMotion>
  );
}
