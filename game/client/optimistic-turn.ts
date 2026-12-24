import type { MatchView } from "@/game/client/match-connection";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";

/** Shows a player's own hit or stay at once, before the match answers. */
export function withOptimisticTurn({ snapshot, pending }: MatchView): MatchSnapshot | null {
  if (!snapshot) {
    return null;
  }
  const { viewerPlayerId, activePlayerId, version } = snapshot;
  const turn = pending.find(
    (request) => request.type === "TAKE_TURN" && request.expectedVersion === version,
  );
  return turn?.type === "TAKE_TURN" && viewerPlayerId && viewerPlayerId === activePlayerId
    ? { ...snapshot, optimisticTurn: { action: turn.action, playerId: viewerPlayerId } }
    : snapshot;
}
