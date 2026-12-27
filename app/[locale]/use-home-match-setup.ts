import * as Result from "effect/Result";
import { parseAsString, useQueryState } from "nuqs";
import { useExtracted } from "next-intl";
import { type SubmitEvent, startTransition, useEffect, useState } from "react";
import { toast } from "@/shared/ui/toast-queue";

import { createMatch, findLobby, joinByCode } from "@/game/client/match-server";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import { setupScreen } from "@/game/client/setup";
import { playerNameIssueMessage } from "@/shared/lib/player-name-issue-message";
import type { TrimmedPlayerNameIssue } from "@/shared/lib/player-name-validation";
import { usePlayerLocalPrefs } from "@/shared/lib/use-player-local-prefs";
import { prefetchAndPushGameMatch } from "@/shared/i18n/match-navigation";
import { useRouter } from "@/shared/i18n/navigation";
import { useSessionId } from "@/shared/lib/use-session-id";

const NO_USED_COLORS: readonly string[] = [];

async function lookUpColors(lobbyCode: string, signal?: AbortSignal) {
  const lobby = await findLobby(lobbyCode, signal);
  return { lobbyCode, usedColorIds: lobby?.usedColorIds ?? NO_USED_COLORS };
}

/** The colors taken in the lobby being typed. The match has the final say when the player joins. */
function useLobbyColors(lobbyCode: string | null) {
  const [found, setFound] = useState({ lobbyCode: "", usedColorIds: NO_USED_COLORS });

  useEffect(() => {
    if (!lobbyCode) {
      return undefined;
    }
    const lookup = new AbortController();
    lookUpColors(lobbyCode, lookup.signal).then(setFound, () => {});
    return () => lookup.abort();
  }, [lobbyCode]);

  return {
    usedColorIds: found.lobbyCode === lobbyCode ? found.usedColorIds : NO_USED_COLORS,
    refreshColors: (code: string) => lookUpColors(code).then(setFound, () => {}),
  };
}

function useHomeLobbyState() {
  const [joinCode, setJoinCode] = useQueryState("code", {
    ...parseAsString,
    parse: (value) => value.toUpperCase(),
    serialize: (value) => value.toUpperCase(),
  });
  const [hasOpenedJoinFlow, setHasOpenedJoinFlow] = useState(!!joinCode);

  return {
    joinCode,
    setJoinCode,
    hasOpenedJoinFlow,
    setHasOpenedJoinFlow,
  };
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
  const { joinCode, setJoinCode, hasOpenedJoinFlow, setHasOpenedJoinFlow } = useHomeLobbyState();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const t = useExtracted("MatchSetup");
  const { translateToast: translateError } = useAppErrors();
  const labels = useHomeMatchSetupLabels();
  const getPlayerNameIssueToast = useMatchSetupPlayerNameIssueToast();

  const input = {
    name,
    color: colorId,
    session: sessionId,
    code: joinCode,
    opened: hasOpenedJoinFlow,
    busy: isSubmitting,
  };
  const { lookup } = setupScreen({ ...input, used: NO_USED_COLORS });
  const { usedColorIds, refreshColors } = useLobbyColors(lookup);
  const view = setupScreen({ ...input, used: usedColorIds });
  const { selectedColorId, issue, create, join } = view;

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
    setIsSubmitting(true);
    try {
      const result = join ? await joinByCode(join) : create ? await createMatch(create) : undefined;
      if (!result) throw new Error("Missing lobby submission");
      if (Result.isFailure(result)) {
        if (join && result.failure._tag === "PlayerColorAlreadyTaken")
          await refreshColors(join.lobbyCode);
        toast.error(translateError(result.failure));
        return;
      }
      startTransition(() => prefetchAndPushGameMatch(router, result.success.matchId));
    } catch {
      toast.error(join ? t("Could not join the game.") : t("Could not create the match."));
    } finally {
      setIsSubmitting(false);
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
    setHasOpenedJoinFlow,
    submit,
    labels,
  };
}
