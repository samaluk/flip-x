"use client";

import * as Result from "effect/Result";
import { useExtracted } from "next-intl";
import { useActionState, useState } from "react";
import { toast } from "@/shared/ui/toast-queue";

import { useMatchRequest } from "@/game/client/match-connection-provider";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { setupScreen } from "@/game/client/setup";
import { usePlayerLocalPrefs } from "@/shared/lib/use-player-local-prefs";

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
  const { selectedColorId, issue, usedColorIds, seat } = setupScreen({
    name: playerName,
    color: colorId,
    session: sessionId,
    players,
  });

  const [, joinFormAction, isJoining] = useActionState(async () => {
    if (!seat || !selectedColorId) {
      if (issue && issue !== "code") toast.error(getPlayerNameIssueToast(issue));
      return null;
    }

    const result = await toastResultMutationFailure(request(seat), {
      missingMessage: t("Could not join the game."),
      translateError,
    });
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
    usedColorIds: [...usedColorIds],
  };
}
