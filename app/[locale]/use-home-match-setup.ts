import { parseAsString, useQueryState } from "nuqs";
import { useExtracted } from "next-intl";
import { type SubmitEvent, startTransition, useEffect, useState } from "react";
import { toast } from "@/shared/ui/toast-queue";

import { createMatch, findLobby, joinByCode } from "@/game/client/match-server";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import { resolvePlayerColorId } from "@/shared/lib/player-local-prefs";
import { playerNameIssueMessage } from "@/shared/lib/player-name-issue-message";
import type { TrimmedPlayerNameIssue } from "@/shared/lib/player-name-validation";
import { usePlayerLocalPrefs } from "@/shared/lib/use-player-local-prefs";
import { prefetchAndPushGameMatch } from "@/shared/i18n/match-navigation";
import { useRouter } from "@/shared/i18n/navigation";
import { useSessionId } from "@/shared/lib/use-session-id";
import { executeMatchSubmission } from "./home-submission";

const NO_USED_COLORS: readonly string[] = [];

/** The colors taken in the lobby being typed. The match has the final say when the player joins. */
function useLobbyColors(lobbyCode: string | null) {
  const [found, setFound] = useState({ lobbyCode: "", usedColorIds: NO_USED_COLORS });

  useEffect(() => {
    if (lobbyCode?.length !== 4) {
      return undefined;
    }
    const lookup = new AbortController();
    findLobby(lobbyCode, lookup.signal).then(
      (lobby) => setFound({ lobbyCode, usedColorIds: lobby?.usedColorIds ?? NO_USED_COLORS }),
      () => {},
    );
    return () => lookup.abort();
  }, [lobbyCode]);

  return found.lobbyCode === lobbyCode ? found.usedColorIds : NO_USED_COLORS;
}

function useHomeLobbyState() {
  const [joinCode, setJoinCode] = useQueryState("code", {
    ...parseAsString,
    parse: (value) => value.toUpperCase(),
    serialize: (value) => value.toUpperCase(),
  });
  const [hasOpenedJoinFlow, setHasOpenedJoinFlow] = useState(!!joinCode);
  const usedColorIds = useLobbyColors(joinCode);

  return {
    joinCode,
    setJoinCode,
    hasOpenedJoinFlow,
    setHasOpenedJoinFlow,
    isJoinMode: Boolean(joinCode) || hasOpenedJoinFlow,
    usedColorIds,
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
  const { joinCode, setJoinCode, isJoinMode, setHasOpenedJoinFlow, usedColorIds } =
    useHomeLobbyState();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const t = useExtracted("MatchSetup");
  const { translateToast: translateError } = useAppErrors();
  const labels = useHomeMatchSetupLabels();
  const getPlayerNameIssueToast = useMatchSetupPlayerNameIssueToast();

  const selectedColorId = resolvePlayerColorId(colorId, usedColorIds);

  const navigateToMatch = (matchId: string) => {
    startTransition(() => {
      prefetchAndPushGameMatch(router, matchId);
    });
  };

  async function handleCreate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    await executeMatchSubmission({
      name,
      selectedColorId,
      sessionId,
      setName,
      setColorId,
      setIsSubmitting,
      getPlayerNameIssueToast,
      translateError,
      onSuccess: navigateToMatch,
      perform: (hostName, session) =>
        createMatch({ sessionId: session, hostName, hostColorId: selectedColorId }),
      getFallbackErrorToast: () => t("Could not create the match."),
    });
  }

  async function handleJoin(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const lobbyCode = (joinCode ?? "").trim();
    if (lobbyCode.length !== 4) {
      toast.error(t("Please enter a 4-character code."));
      return;
    }

    await executeMatchSubmission({
      name,
      selectedColorId,
      sessionId,
      setName,
      setColorId,
      setIsSubmitting,
      getPlayerNameIssueToast,
      translateError,
      onSuccess: navigateToMatch,
      perform: (playerName, session) =>
        joinByCode({ sessionId: session, lobbyCode, playerName, playerColorId: selectedColorId }),
      getFallbackErrorToast: () => t("Could not join the game."),
    });
  }

  return {
    name,
    setName,
    joinCode,
    setJoinCode,
    isJoinMode,
    isSubmitting,
    selectedColorId,
    setColorId,
    usedColorIds,
    sessionId,
    setHasOpenedJoinFlow,
    handleCreate,
    handleJoin,
    labels,
  };
}
