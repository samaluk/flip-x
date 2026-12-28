"use client";

import { isPlayerColorId } from "@/shared/lib/player-colors";
import { View, type Bindings } from "@/game/ui/view";
import { useLobbyClipboard } from "@/game/hooks/use-lobby-clipboard";
import { MatchCommandProvider } from "@/game/hooks/use-match-command";
import { GameSettingsPanel } from "@/game/screens/game-settings-panel";
import { GameTable } from "@/game/screens/game-table";
import { LobbyCodeDisplay } from "@/game/screens/lobby-code-display";

import { StartGameButton } from "@/game/screens/start-game-button";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import type { PlayerColorId } from "@/shared/lib/player-colors";
export type GamePageContentProps = {
  snapshot: MatchSnapshot;
  playerName: string;
  selectedColorId: PlayerColorId | null;
  usedColorIds: string[];
  isJoining: boolean;
  joinFormAction: () => void;
  onPlayerNameChange: (value: string) => void;
  onColorChange: (colorId: PlayerColorId) => void;
};

export function GamePageError({ title, body }: { title: string; body: string }) {
  return <View request={{ alert: { title, body } }} />;
}

export function GamePageContent(p: GamePageContentProps) {
  return <MatchContent key={JSON.stringify([p.snapshot.matchId, p.snapshot.lobbyCode])} {...p} />;
}

function MatchContent(p: GamePageContentProps) {
  const clipboard = useLobbyClipboard();
  const { snapshot } = p;
  const fields = {
    name: p.playerName,
    color: p.selectedColorId,
    used: p.usedColorIds,
    busy: p.isJoining,
  };
  return (
    <MatchCommandProvider>
      <View
        request={{ matchPage: { snapshot, fields, feedback: clipboard.feedback } }}
        bindings={{
          change: {
            name: p.onPlayerNameChange,
            color: (id) => {
              if (isPlayerColorId(id)) p.onColorChange(id);
            },
          },
          click: { invite: clipboard.invite },
          submit: { join: p.joinFormAction },
          slots: matchSlots(snapshot, clipboard),
        }}
      />
    </MatchCommandProvider>
  );
}

function matchSlots(
  snapshot: MatchSnapshot,
  clipboard: ReturnType<typeof useLobbyClipboard>,
): Bindings["slots"] {
  return {
    code: (code) => <LobbyCodeDisplay key="code" code={code} clipboard={clipboard} />,
    start: (state) => (
      <StartGameButton key="start" version={snapshot.version} disabled={state === "disabled"} />
    ),
    settings: () => <GameSettingsPanel key="settings" snapshot={snapshot} />,
    table: () => <GameTable key="table" snapshot={snapshot} />,
  };
}
