"use client";

import { isPlayerColorId } from "@/shared/lib/player-colors";
import { useActionState } from "react";
import { LazyMotion, domAnimation } from "motion/react";
import { View, type Bindings } from "@/game/ui/view";
import { useLobbyClipboard } from "@/game/hooks/use-lobby-clipboard";
import { useMatchCommands } from "@/game/hooks/use-match-command";
import { useTableDisplay } from "@/game/hooks/use-table-display";
import { useViewMessages } from "@/game/ui/_generated/messages";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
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
  const { version } = snapshot;
  const { isPending: busy, send } = useMatchCommands();
  const { sections, id, display } = useTableDisplay(snapshot);
  const messages = useViewMessages();
  const { gameActionFailed } = useAppErrors();
  const [, start, starting] = useActionState(async () => {
    await send({ kind: "start", version }, messages["StartGameButton.failure"]({}));
    return null;
  }, null);
  const setting = (target: string) => (value: string) =>
    void send({ kind: "setting", version, target, value }, messages["GameSettings.failure"]({}));
  const bindings: Bindings = {
    selection: { sections },
    change: {
      target: setting("target"),
      max: setting("max"),
      name: p.onPlayerNameChange,
      color: (value) => {
        if (isPlayerColorId(value)) p.onColorChange(value);
      },
    },
    click: {
      invite: clipboard.invite,
      copy: clipboard.copy,
      preset: setting("preset"),
      hit: () => void send({ kind: "hit", version }, gameActionFailed),
      stay: () => void send({ kind: "stay", version }, gameActionFailed),
      next: () => void send({ kind: "next", version }, gameActionFailed),
      target: (target) => void send({ kind: "target", version, target }, gameActionFailed),
    },
    submit: { join: p.joinFormAction, start },
  };
  return (
    <LazyMotion features={domAnimation}>
      <View
        request={{
          matchPage: {
            snapshot,
            fields,
            feedback: clipboard.feedback,
            busy,
            starting,
            id,
            display,
          },
        }}
        bindings={bindings}
      />
    </LazyMotion>
  );
}
