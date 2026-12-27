"use client";

import { LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";

import { renderTable, type TableScreen } from "@/game/client/screen";
import { MatchCommandProvider } from "@/game/hooks/use-match-command";
import { GameSettingsPanel } from "@/game/screens/game-settings-panel";
import { GameTable } from "@/game/screens/game-table";
import { LobbyCodeDisplay } from "@/game/screens/lobby-code-display";
import { PlayerColorPicker } from "@/game/ui/player-color-picker";
import { StartGameButton } from "@/game/screens/start-game-button";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import type { PlayerColorId } from "@/shared/lib/player-colors";
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

export type GamePageContentProps = {
  matchId: string;
  snapshot: MatchSnapshot;
  playerName: string;
  selectedColorId: PlayerColorId;
  usedColorIds: string[];
  isJoining: boolean;
  joinFormAction: () => void;
  onPlayerNameChange: (value: string) => void;
  onColorChange: (colorId: PlayerColorId) => void;
  onCopyInvite: () => void;
};

export function GamePageError({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <Alert>
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{body}</AlertDescription>
      </Alert>
    </div>
  );
}

export function GamePageContent({
  matchId,
  snapshot,
  playerName,
  selectedColorId,
  usedColorIds,
  isJoining,
  joinFormAction,
  onPlayerNameChange,
  onColorChange,
  onCopyInvite,
}: GamePageContentProps) {
  const screen = renderTable(snapshot);
  const panels = {
    header: (
      <GamePageHeader
        key="header"
        screen={screen}
        snapshot={snapshot}
        onCopyInvite={onCopyInvite}
      />
    ),
    join: (
      <GameJoinForm
        key="join"
        {...{
          playerName,
          selectedColorId,
          usedColorIds,
          isJoining,
          joinFormAction,
          onPlayerNameChange,
          onColorChange,
        }}
      />
    ),
    settings: <GameSettingsPanel key="settings" snapshot={snapshot} canEdit={screen.canEdit} />,
    table: <GameTable key="table" snapshot={snapshot} />,
  };
  return (
    <MatchCommandProvider key={matchId}>
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-3 pbs-4 pbe-6 sm:gap-5 sm:px-5 sm:pbs-5 sm:pbe-8 lg:px-6">
        {screen.page.map((panel) => panels[panel])}
      </main>
    </MatchCommandProvider>
  );
}

function GamePageHeader({
  snapshot,
  screen,
  onCopyInvite,
}: {
  snapshot: MatchSnapshot;
  screen: TableScreen;
  onCopyInvite: () => void;
}) {
  const t = useExtracted("Game");
  const showLobbyActions = screen.page.includes("settings") || !screen.viewer;
  const header = {
    code: <LobbyCodeDisplay key="code" code={snapshot.lobbyCode ?? ""} />,
    start: (
      <StartGameButton key="start" version={snapshot.version} disabled={screen.startDisabled} />
    ),
  };
  return (
    <div
      className={
        showLobbyActions
          ? "flex flex-wrap items-center justify-between gap-3 pe-24 sm:pe-28"
          : "flex justify-end pe-24 sm:pe-28"
      }
    >
      {showLobbyActions ? (
        <div className="flex flex-wrap items-center gap-3">
          {screen.header.map((item) => header[item])}
        </div>
      ) : null}
      <Button variant={showLobbyActions ? "outline" : "ghost"} size="sm" onClick={onCopyInvite}>
        <LinkIcon />
        <span className="hidden sm:inline">{t("Copy invite link")}</span>
      </Button>
    </div>
  );
}

function GameJoinForm({
  playerName,
  selectedColorId,
  usedColorIds,
  isJoining,
  joinFormAction,
  onPlayerNameChange,
  onColorChange,
}: Omit<GamePageContentProps, "matchId" | "snapshot" | "onCopyInvite">) {
  const t = useExtracted("Game");

  return (
    <div className="surface-elevated rounded-2xl p-6">
      <h2 className="font-heading text-lg font-medium tracking-tight text-foreground">
        {t("Join the game")}
      </h2>
      <p className="mbs-1 mbe-4 text-sm text-muted-foreground">
        {t("Enter your name to claim a seat at the table.")}
      </p>
      <form action={joinFormAction} className="flex flex-col gap-4 sm:max-w-md">
        <div className="flex gap-3">
          <Input
            value={playerName}
            onChange={(event) => onPlayerNameChange(event.target.value)}
            placeholder={t("Your name")}
            maxLength={20}
            className="max-w-xs"
          />
          <Button type="submit" disabled={isJoining || !playerName.trim()}>
            {t("Join Game")}
          </Button>
        </div>
        <PlayerColorPicker
          value={selectedColorId}
          onChange={onColorChange}
          usedColorIds={usedColorIds}
          label={t("Player color")}
        />
      </form>
    </div>
  );
}
