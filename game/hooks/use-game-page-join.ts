"use client";

import { useEntryTransport } from "@/game/hooks/use-entry-transport";
import { useExtracted } from "next-intl";
import { useReducer } from "react";
import { toast } from "@/shared/ui/toast-queue";

import { useMatchRequest } from "@/game/client/match-connection-provider";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { setupScreen, updateHome } from "@/game/client/setup";
import { usePlayerLocalPrefs } from "@/game/hooks/use-player-local-prefs";

import { isPlayerColorId } from "@/shared/lib/player-colors";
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

export function useSeatEntry(matchId: string, session: string | undefined) {
  const table = { kind: "table", matchId, session } as const;
  const [state, dispatch] = useReducer(updateHome, table, (event) => updateHome(undefined, event));
  if (state.table !== matchId || state.viewer !== (session ?? null)) dispatch(table);
  return { state, dispatch };
}

export function useGamePageJoin(
  players: MatchSnapshot["players"] | undefined,
  { state, dispatch }: ReturnType<typeof useSeatEntry>,
) {
  const request = useMatchRequest();
  const playerName = state.draft ?? "";
  const { colorId, setColorId } = usePlayerLocalPrefs();
  const t = useExtracted("Game");
  const { translateToast: translateError } = useAppErrors();
  const getPlayerNameIssueToast = useGamePlayerNameIssueToast();
  const { selectedColorId, usedColorIds } = setupScreen({
    name: playerName,
    color: colorId,
    session: state.viewer ?? undefined,
    players,
    busy: state.busy,
  });

  useEntryTransport(state, dispatch, state.seat, request, ({ color, failure, toast: issue }) => {
    if (color && isPlayerColorId(color)) setColorId(color);
    if (failure) toast.error(translateError(failure));
    if (issue === "join") toast.error(t("Could not join the game."));
    if (issue === "empty" || issue === "too_long" || issue === "no_session")
      toast.error(getPlayerNameIssueToast(issue));
  });

  return {
    joinFormAction: () =>
      dispatch({
        kind: "submit",
        revision: state.revision,
        name: playerName,
        color: colorId,
        players,
      }),
    isJoining: state.busy,
    playerName,
    selectedColorId,
    setColorId,
    setPlayerName: (name: string) => dispatch({ kind: "edit", name }),
    usedColorIds: [...usedColorIds],
  };
}
