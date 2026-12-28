"use client";

import { useExtracted } from "next-intl";
import { toast } from "@/shared/ui/toast-queue";

import { useMatchView } from "@/game/client/match-connection-provider";
import { withOptimisticTurn } from "@/game/client/optimistic-turn";
import { useGamePageJoin } from "@/game/hooks/use-game-page-join";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import type { PlayerColorId } from "@/shared/lib/player-colors";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";

export type GamePageState = {
  matchId: string;
  snapshot: MatchSnapshot | undefined;
  isLoading: boolean;
  playerName: string;
  selectedColorId: PlayerColorId | null;
  usedColorIds: string[];
  isJoining: boolean;
  joinFormAction: () => void;
  onPlayerNameChange: (value: string) => void;
  onColorChange: (colorId: PlayerColorId) => void;
  onCopyInvite: (invite: string) => void;
  matchNotFoundTitle: string;
  matchNotFoundBody: string;
};

export function useGamePageState(matchId: string, sessionId: string): GamePageState {
  const view = useMatchView();
  const snapshot = withOptimisticTurn(view) ?? undefined;
  const t = useExtracted("Game");
  const { matchNotFoundTitle } = useAppErrors();
  const {
    joinFormAction,
    isJoining,
    playerName,
    selectedColorId,
    setColorId,
    setPlayerName,
    usedColorIds,
  } = useGamePageJoin(snapshot?.players, sessionId);

  const onCopyInvite = async (invite: string) => {
    try {
      const url = invite ? window.location.origin + invite : window.location.href;
      await navigator.clipboard.writeText(url);
      toast.success(t("Invite link copied."));
    } catch {
      toast.error(t("Could not copy the invite link."));
    }
  };

  return {
    matchId,
    snapshot,
    isLoading: view.snapshot === undefined,
    playerName,
    selectedColorId,
    usedColorIds,
    isJoining,
    joinFormAction,
    onPlayerNameChange: setPlayerName,
    onColorChange: setColorId,
    onCopyInvite: (invite) => void onCopyInvite(invite),
    matchNotFoundTitle,
    matchNotFoundBody: t("The requested match is unavailable or has not been created yet."),
  };
}
