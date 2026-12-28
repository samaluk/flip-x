"use client";

import { MatchConnectionProvider } from "@/game/client/match-connection-provider";
import { useGamePageState } from "@/game/hooks/use-game-page-state";
import { GamePageContent, GamePageError } from "@/game/screens/game-page-content";
import { GamePageLoading } from "@/game/screens/game-page-loading";
import { useSessionId } from "@/shared/lib/use-session-id";

export function GamePageClient({ matchId }: { matchId: string }) {
  const sessionId = useSessionId();
  if (!sessionId) {
    return <GamePageLoading />;
  }
  return (
    <MatchConnectionProvider key={matchId} matchId={matchId} sessionId={sessionId}>
      <GamePage matchId={matchId} sessionId={sessionId} />
    </MatchConnectionProvider>
  );
}

export function GamePage({ matchId, sessionId }: { matchId: string; sessionId: string }) {
  const { snapshot, isLoading, ...state } = useGamePageState(matchId, sessionId);

  if (isLoading) {
    return <GamePageLoading />;
  }
  return snapshot ? (
    <GamePageContent {...state} snapshot={snapshot} />
  ) : (
    <GamePageError title={state.matchNotFoundTitle} body={state.matchNotFoundBody} />
  );
}
