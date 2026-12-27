"use client";

import { useMatchRequest } from "@/game/client/match-connection-provider";
import { useMatchCommand } from "@/game/hooks/use-match-command";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import type { MatchRequest } from "@/game/protocol/match-protocol";
import { GameTableView } from "@/game/screens/game-table-view";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";

export function GameTable({ snapshot }: { snapshot: MatchSnapshot }) {
  const request = useMatchRequest();
  const { gameActionFailed } = useAppErrors();
  const { isPending, send } = useMatchCommand();
  const { version: expectedVersion } = snapshot;

  function play(move: MatchRequest) {
    void send(() => request(move), gameActionFailed);
  }

  return (
    <GameTableView
      snapshot={snapshot}
      isPending={isPending}
      onHit={() => play({ type: "TAKE_TURN", expectedVersion, action: "hit" })}
      onStay={() => play({ type: "TAKE_TURN", expectedVersion, action: "stay" })}
      onResolveAction={(targetPlayerId) =>
        play({ type: "RESOLVE_ACTION", expectedVersion, targetPlayerId })
      }
      onStartNextRound={() => play({ type: "START_NEXT_ROUND", expectedVersion })}
    />
  );
}
