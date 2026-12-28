"use client";

import { MatchConnectionProvider } from "@/game/client/match-connection-provider";
import { useSeatEntry } from "@/game/hooks/use-game-page-join";
import { useGamePageState } from "@/game/hooks/use-game-page-state";
import { GamePageContent, GamePageError } from "@/game/screens/game-page-content";
import { GamePageLoading } from "@/game/screens/game-page-loading";
import { View } from "@/game/ui/view";
import { useSessionId } from "@/game/client/use-session-id";

export function GamePageClient({ matchId }: { matchId: string }) {
  const { sessionId, blocked, retry } = useSessionId();
  const entry = useSeatEntry(matchId, sessionId);
  if (blocked) return <View request="sessionHelp" bindings={{ click: { retry } }} />;
  if (!sessionId) {
    return <GamePageLoading />;
  }
  return (
    <MatchConnectionProvider
      key={JSON.stringify([matchId, sessionId])}
      matchId={matchId}
      sessionId={sessionId}
    >
      <GamePage entry={entry} />
    </MatchConnectionProvider>
  );
}

export function GamePage({ entry }: { entry: ReturnType<typeof useSeatEntry> }) {
  const { snapshot, isLoading, ...state } = useGamePageState(entry);

  if (isLoading) {
    return <GamePageLoading />;
  }
  return snapshot ? (
    <GamePageContent {...state} snapshot={snapshot} />
  ) : (
    <GamePageError title={state.matchNotFoundTitle} body={state.matchNotFoundBody} />
  );
}
