"use client";

import { useExtracted } from "next-intl";

import { useMatchView } from "@/game/client/match-connection-provider";
import { withOptimisticTurn } from "@/game/client/optimistic-turn";
import { useGamePageJoin, type useSeatEntry } from "@/game/hooks/use-game-page-join";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import type { PlayerColorId } from "@/shared/lib/player-colors";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";

export type GamePageState = {
  snapshot: MatchSnapshot | undefined;
  isLoading: boolean;
  playerName: string;
  selectedColorId: PlayerColorId | null;
  usedColorIds: string[];
  isJoining: boolean;
  joinFormAction: () => void;
  onPlayerNameChange: (value: string) => void;
  onColorChange: (colorId: PlayerColorId) => void;
  matchNotFoundTitle: string;
  matchNotFoundBody: string;
};

export function useGamePageState(entry: ReturnType<typeof useSeatEntry>): GamePageState {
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
  } = useGamePageJoin(snapshot?.players, entry);

  return {
    snapshot,
    isLoading: view.snapshot === undefined,
    playerName,
    selectedColorId,
    usedColorIds,
    isJoining,
    joinFormAction,
    onPlayerNameChange: setPlayerName,
    onColorChange: setColorId,
    matchNotFoundTitle,
    matchNotFoundBody: t("The requested match is unavailable or has not been created yet."),
  };
}
