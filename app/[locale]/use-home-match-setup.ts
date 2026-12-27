import * as Result from "effect/Result";
import { parseAsString, useQueryState } from "nuqs";
import { useExtracted } from "next-intl";
import { type SubmitEvent, startTransition, useEffect, useReducer } from "react";
import { toast } from "@/shared/ui/toast-queue";

import { createMatch, findLobby, joinByCode } from "@/game/client/match-server";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import { setupScreen, updateHome } from "@/game/client/setup";
import { playerNameIssueMessage } from "@/shared/lib/player-name-issue-message";
import type { TrimmedPlayerNameIssue } from "@/shared/lib/player-name-validation";
import { usePlayerLocalPrefs } from "@/shared/lib/use-player-local-prefs";
import { prefetchAndPushGameMatch } from "@/shared/i18n/match-navigation";
import { useRouter } from "@/shared/i18n/navigation";
import { useSessionId } from "@/shared/lib/use-session-id";

function useHomeLobbyState() {
  const [joinCode, setJoinCode] = useQueryState("code", {
    ...parseAsString,
    parse: (value) => value.toUpperCase(),
    serialize: (value) => value.toUpperCase(),
  });
  const [state, dispatch] = useReducer(updateHome, joinCode, (code) =>
    updateHome(undefined, { kind: "init", code }),
  );
  return { joinCode, setJoinCode, state, dispatch };
}

function useMatchSetupPlayerNameIssueToast() {
  const t = useExtracted("MatchSetup");

  return (issue: TrimmedPlayerNameIssue) =>
    playerNameIssueMessage(issue, {
      empty: t("Please enter your name."),
      too_long: t("Name must be 20 characters or less."),
      no_session: t("Session not available."),
    });
}

function useHomeMatchSetupLabels() {
  const t = useExtracted("MatchSetup");
  const tLobby = useExtracted("Lobby");

  return {
    title: t("flip-x"),
    subtitleJoin: t("Enter your name and join the game"),
    subtitleCreate: t("Create a game or join an existing one"),
    yourName: t("Your name"),
    namePlaceholder: t("Enter your name"),
    playerColor: t("Player color"),
    createNewGame: t("Create New Game"),
    or: t("or"),
    joinExistingGame: t("Join Existing Game"),
    lobbyCode: tLobby("Lobby code"),
    codePlaceholder: tLobby("ABCD"),
    cancel: t("Cancel"),
    joinGame: t("Join Game"),
  };
}

export function useHomeMatchSetup() {
  const router = useRouter();
  const sessionId = useSessionId();
  const { name, setName, colorId, setColorId } = usePlayerLocalPrefs();
  const { joinCode, setJoinCode, state, dispatch } = useHomeLobbyState();
  const t = useExtracted("MatchSetup");
  const { translateToast: translateError } = useAppErrors();
  const labels = useHomeMatchSetupLabels();
  const getPlayerNameIssueToast = useMatchSetupPlayerNameIssueToast();

  const view = setupScreen({ ...state, name, color: colorId, session: sessionId, code: joinCode });
  const { selectedColorId, issue, create, join, lookup, usedColorIds } = view;
  useEffect(() => {
    if (!lookup) return undefined;
    const controller = new AbortController();
    findLobby(lookup, controller.signal).then(
      (lobby) => {
        if (!controller.signal.aborted)
          dispatch({
            kind: "found",
            revision: state.revision,
            code: lookup,
            used: lobby?.usedColorIds,
          });
      },
      () => {},
    );
    return () => controller.abort();
  }, [lookup, state.revision, dispatch]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (issue === "code") {
      toast.error(t("Please enter a 4-character code."));
      return;
    }
    setName(name.trim());
    setColorId(selectedColorId);
    if (issue) {
      toast.error(getPlayerNameIssueToast(issue));
      return;
    }
    dispatch({ kind: "submit" });
    let reason: string | undefined;
    try {
      const result = join ? await joinByCode(join) : create ? await createMatch(create) : undefined;
      if (!result) throw new Error("Missing lobby submission");
      if (Result.isFailure(result)) {
        reason = result.failure._tag;
        toast.error(translateError(result.failure));
        return;
      }
      startTransition(() => prefetchAndPushGameMatch(router, result.success.matchId));
    } catch {
      toast.error(join ? t("Could not join the game.") : t("Could not create the match."));
    } finally {
      dispatch({ kind: "finish", reason });
    }
  }
  return {
    name,
    setName,
    joinCode,
    setJoinCode,
    isJoinMode: view.form === "join",
    disabled: view.disabled,
    selectedColorId,
    setColorId,
    usedColorIds,
    sessionId,
    openJoin: () => dispatch({ kind: "open" }),
    cancelJoin: () => {
      dispatch({ kind: "cancel" });
      void setJoinCode(null);
    },
    submit,
    labels,
  };
}
