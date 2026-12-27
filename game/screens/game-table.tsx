"use client";

import { useMatchCommand } from "@/game/hooks/use-match-command";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import type { Interaction } from "@/game/client/screen";
import { GameTableView } from "@/game/screens/game-table-view";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";

export function GameTable({ snapshot }: { snapshot: MatchSnapshot }) {
  const { gameActionFailed } = useAppErrors();
  const { isPending, send } = useMatchCommand();
  const { version } = snapshot;

  function play(move: Interaction) {
    void send(move, gameActionFailed);
  }

  return (
    <GameTableView
      snapshot={snapshot}
      isPending={isPending}
      onHit={() => play({ version, kind: "hit" })}
      onStay={() => play({ version, kind: "stay" })}
      onResolveAction={(targetPlayerId) =>
        play({ kind: "target", version, target: targetPlayerId })
      }
      onStartNextRound={() => play({ kind: "next", version })}
    />
  );
}
