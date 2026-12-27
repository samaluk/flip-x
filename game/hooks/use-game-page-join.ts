"use client";
import { interact } from "@/game/client/screen";

import * as Result from "effect/Result";
import { useExtracted } from "next-intl";
import { useActionState, useState } from "react";
import { toast } from "@/shared/ui/toast-queue";

import { useMatchRequest } from "@/game/client/match-connection-provider";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { setupScreen } from "@/game/client/setup";
import { usePlayerLocalPrefs } from "@/shared/lib/use-player-local-prefs";
import type { PlayerColorId } from "@/shared/lib/player-colors";
import { useSessionId } from "@/shared/lib/use-session-id";
import { toastResultMutationFailure } from "@/shared/lib/result-mutation-toast";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import { playerNameIssueMessage } from "@/shared/lib/player-name-issue-message";
import { type TrimmedPlayerNameIssue } from "@/shared/lib/player-name-validation";

function useGamePlayerNameIssueToast() {
  const t = useExtracted("Game");

  return (issue: TrimmedPlayerNameIssue) =>
    playerNameIssueMessage(issue, {
      empty: t("Please enter your name."),
      too_long: t("Name must be 20 characters or less."),
      no_session: t("Session not available."),
    });
}

export function useGamePageJoin(players: MatchSnapshot["players"] | undefined) {
  const sessionId = useSessionId();
  const request = useMatchRequest();
  const [playerName, setPlayerName] = useState("");
  const { colorId, setColorId } = usePlayerLocalPrefs();
  const t = useExtracted("Game");
  const { translateToast: translateError } = useAppErrors();
  const getPlayerNameIssueToast = useGamePlayerNameIssueToast();
  const usedColorIds =
    players
      ?.map((player) => player.colorId)
      .filter((playerColorId): playerColorId is string => typeof playerColorId === "string") ?? [];
  const { selectedColorId, issue } = setupScreen({
    name: playerName,
    color: colorId,
    session: sessionId,
    used: usedColorIds,
  });

  const [, joinFormAction, isJoining] = useActionState(async () => {
    const trimmedName = playerName.trim();
    const nameIssue = issue;
    if (nameIssue && nameIssue !== "code") {
      toast.error(getPlayerNameIssueToast(nameIssue));
      return null;
    }

    const result = await toastResultMutationFailure(
      request(interact({ kind: "join", name: trimmedName, color: selectedColorId })),
      {
        missingMessage: t("Could not join the game."),
        translateError,
      },
    );
    if (!result || Result.isFailure(result)) {
      return null;
    }

    setColorId(selectedColorId);
    setPlayerName("");
    return null;
  }, null);

  return {
    joinFormAction,
    isJoining,
    playerName,
    selectedColorId,
    setColorId,
    setPlayerName,
    usedColorIds,
  } satisfies {
    joinFormAction: typeof joinFormAction;
    isJoining: boolean;
    playerName: string;
    selectedColorId: PlayerColorId;
    setColorId: (colorId: PlayerColorId) => void;
    setPlayerName: (value: string) => void;
    usedColorIds: string[];
  };
}
