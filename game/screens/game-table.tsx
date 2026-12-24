"use client";

import refs from "@/confect/_generated/refs";
import { useMatchCommand } from "@/game/hooks/use-match-command";
import { GameTableView } from "@/game/screens/game-table-view";
import type { Id } from "@/convex/_generated/dataModel";
import {
  type SessionConfectOptimisticLocalStore,
  useSessionConfectMutation,
} from "@/shared/lib/confect-hooks";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import type { MatchSnapshot } from "@/game/logic/view-models";

type TakeTurnArgs = {
  matchId: string;
  expectedVersion: number;
  idempotencyKey: string;
  action: "hit" | "stay";
};

function canOptimisticallyMarkTurn(
  snapshot: MatchSnapshot | null | undefined,
  expectedVersion: number,
): snapshot is MatchSnapshot & { viewerPlayerId: Id<"players"> } {
  return (
    !!snapshot &&
    snapshot.version === expectedVersion &&
    !!snapshot.viewerPlayerId &&
    snapshot.viewerPlayerId === snapshot.activePlayerId
  );
}

function markOptimisticTurn(
  localStore: SessionConfectOptimisticLocalStore,
  matchId: Id<"matches">,
  args: TakeTurnArgs,
) {
  const current = localStore.getQuery(refs.public.matches.getMatchSnapshot, { matchId });

  if (!canOptimisticallyMarkTurn(current, args.expectedVersion)) {
    return;
  }

  localStore.setQuery(
    refs.public.matches.getMatchSnapshot,
    { matchId },
    {
      ...current,
      optimisticTurn: {
        action: args.action,
        playerId: current.viewerPlayerId,
      },
    },
  );
}

const optimisticTakeTurn =
  (matchId: Id<"matches">) =>
  (localStore: SessionConfectOptimisticLocalStore, args: TakeTurnArgs) => {
    markOptimisticTurn(localStore, matchId, args);
  };

export function GameTable({ snapshot }: { snapshot: MatchSnapshot }) {
  const matchId = snapshot.matchId;
  const takeTurn = useSessionConfectMutation(refs.public.turns.takeTurn).withOptimisticUpdate(
    optimisticTakeTurn(matchId),
  );
  const resolveAction = useSessionConfectMutation(refs.public.turns.resolveAction);
  const startNextRound = useSessionConfectMutation(refs.public.rounds.startNextRound);
  const { gameActionFailed } = useAppErrors();
  const { isPending, send } = useMatchCommand();

  function handleHit() {
    void send(
      () =>
        takeTurn({
          matchId,
          expectedVersion: snapshot.version,
          idempotencyKey: crypto.randomUUID(),
          action: "hit",
        }),
      gameActionFailed,
    );
  }

  function handleStay() {
    void send(
      () =>
        takeTurn({
          matchId,
          expectedVersion: snapshot.version,
          idempotencyKey: crypto.randomUUID(),
          action: "stay",
        }),
      gameActionFailed,
    );
  }

  function handleResolveAction(targetPlayerId: Id<"players">) {
    void send(
      () =>
        resolveAction({
          matchId,
          expectedVersion: snapshot.version,
          idempotencyKey: crypto.randomUUID(),
          targetPlayerId,
        }),
      gameActionFailed,
    );
  }

  function handleStartNextRound() {
    void send(
      () =>
        startNextRound({
          matchId,
          expectedVersion: snapshot.version,
          idempotencyKey: crypto.randomUUID(),
        }),
      gameActionFailed,
    );
  }

  return (
    <GameTableView
      snapshot={snapshot}
      isPending={isPending}
      onHit={handleHit}
      onStay={handleStay}
      onResolveAction={handleResolveAction}
      onStartNextRound={handleStartNextRound}
    />
  );
}
