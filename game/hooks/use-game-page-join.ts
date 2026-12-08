"use client";

import { useSessionId } from "convex-helpers/react/sessions";
import * as Result from "effect/Result";
import { useExtracted } from "next-intl";
import { useActionState, useState } from "react";
import { toast } from "@/shared/ui/toast-queue";

import refs from "@/confect/_generated/refs";
import { matchIdFromConfectWire } from "@/confect/lib/convex-id-bridge";
import type { MatchSnapshot } from "@/game/logic/view-models";
import { resolvePlayerColorId } from "@/shared/lib/player-local-prefs";
import { usePlayerLocalPrefs } from "@/shared/lib/use-player-local-prefs";
import type { PlayerColorId } from "@/shared/lib/player-colors";
import { useSessionConfectMutation } from "@/shared/lib/confect-hooks";
import { toastResultMutationFailure } from "@/shared/lib/result-mutation-toast";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import { playerNameIssueMessage } from "@/shared/lib/player-name-issue-message";
import {
  getTrimmedPlayerNameIssue,
  type TrimmedPlayerNameIssue,
} from "@/shared/lib/player-name-validation";

function useGamePlayerNameIssueToast() {
  const t = useExtracted("Game");

  return (issue: TrimmedPlayerNameIssue) =>
    playerNameIssueMessage(issue, {
      empty: t("Please enter your name."),
      too_long: t("Name must be 20 characters or less."),
      no_session: t("Session not available."),
    });
}

export function useGamePageJoin(matchId: string, players: MatchSnapshot["players"] | undefined) {
  const matchIdConvex = matchIdFromConfectWire(matchId);
  const [sessionId] = useSessionId();
  const joinMatch = useSessionConfectMutation(refs.public.matches.joinMatch);
  const [playerName, setPlayerName] = useState("");
  const { colorId, setColorId } = usePlayerLocalPrefs();
  const t = useExtracted("Game");
  const { translateToast: translateError } = useAppErrors();
  const getPlayerNameIssueToast = useGamePlayerNameIssueToast();
  const usedColorIds =
    players
      ?.map((player) => player.colorId)
      .filter((playerColorId): playerColorId is string => typeof playerColorId === "string") ?? [];
  const selectedColorId = resolvePlayerColorId(colorId, usedColorIds);

  const [, joinFormAction, isJoining] = useActionState(async () => {
    const trimmedName = playerName.trim();
    const nameIssue = getTrimmedPlayerNameIssue(trimmedName, sessionId);
    if (nameIssue) {
      toast.error(getPlayerNameIssueToast(nameIssue));
      return null;
    }

    const result = await toastResultMutationFailure(
      joinMatch({
        matchId: matchIdConvex,
        playerName: trimmedName,
        playerColorId: selectedColorId,
      }),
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
