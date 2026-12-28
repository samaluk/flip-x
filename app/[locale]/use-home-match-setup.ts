import * as Result from "effect/Result";
import { parseAsString, useQueryState } from "nuqs";
import { useExtracted } from "next-intl";
import { startTransition, useEffect, useEffectEvent, useReducer, useRef } from "react";
import { toast } from "@/shared/ui/toast-queue";

import { createMatch, findLobby, joinMatch, type JoinedMatch } from "@/game/client/match-server";
import { lobbyNotFound } from "@/shared/lib/errors/domain";
import { isPlayerColorId } from "@/shared/lib/player-colors";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import { readLobbyCode } from "@/game/logic/lobby-code";
import { setupScreen, updateHome } from "@/game/client/setup";
import { playerNameIssueMessage } from "@/shared/lib/player-name-issue-message";
import type { TrimmedPlayerNameIssue } from "@/shared/lib/player-name-validation";
import { usePlayerLocalPrefs } from "@/shared/lib/use-player-local-prefs";
import { prefetchAndPushGameMatch } from "@/shared/i18n/match-navigation";
import { useRouter } from "@/shared/i18n/navigation";
import { useSessionId } from "@/shared/lib/use-session-id";

const normalizeCode = (value: string) => readLobbyCode(value).normalized;

function useHomeLobbyState() {
  const [joinCode, setJoinCode] = useQueryState("code", {
    ...parseAsString,
    parse: normalizeCode,
    serialize: normalizeCode,
  });
  const lobby = joinCode?.trim() ?? null;
  const [state, dispatch] = useReducer(updateHome, lobby, (code) =>
    updateHome(undefined, { kind: "init", code }),
  );
  if (state.lobby !== lobby) dispatch({ kind: "code", code: lobby });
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

export function useHomeMatchSetup() {
  const router = useRouter();
  const sessionId = useSessionId();
  const { name, setName, colorId, setColorId } = usePlayerLocalPrefs();
  const { joinCode, setJoinCode, state, dispatch } = useHomeLobbyState();
  const t = useExtracted("MatchSetup");
  const { translateToast: translateError } = useAppErrors();
  const getPlayerNameIssueToast = useMatchSetupPlayerNameIssueToast();

  const view = setupScreen({ ...state, name, color: colorId, session: sessionId, code: joinCode });
  const { selectedColorId, issue, create, join, lookup } = view;

  function submit() {
    if (issue === "code") {
      toast.error(t("Please enter a 4-character code."));
      return;
    }
    if (!selectedColorId) return;
    setName(name.trim());
    setColorId(selectedColorId);
    if (issue) {
      toast.error(getPlayerNameIssueToast(issue));
      return;
    }
    if (!join && !create) return;
    dispatch({ kind: "submit", create, join });
  }

  const lookupFailed = useEffectEvent((revision: number, missing: boolean) => {
    if (state.revision === revision && state.pending)
      toast.error(missing ? translateError(lobbyNotFound()) : t("Could not join the game."));
  });

  useEffect(() => {
    if (!lookup || !sessionId) return undefined;
    const controller = new AbortController();
    const revision = state.revision;
    void findLobby(lookup, sessionId, controller.signal)
      .catch(() => undefined)
      .then((lobby) => {
        if (controller.signal.aborted) return;
        if (!lobby) lookupFailed(revision, lobby === null);
        dispatch({
          kind: "found",
          revision,
          code: lookup,
          used: lobby?.usedColorIds,
          matchId: lobby?.matchId,
          id: crypto.randomUUID(),
        });
      });
    return () => controller.abort();
  }, [lookup, sessionId, state.revision, dispatch]);

  const finish = useEffectEvent((result: JoinedMatch | undefined, revision: number) => {
    if (revision !== state.revision || !state.ready) return;
    const color = "join" in state.ready ? state.ready.join.body.request.playerColorId : undefined;
    const reason = result && Result.isFailure(result) ? result.failure._tag : undefined;
    dispatch({ kind: "finish", revision, reason, color });
    if (!result) {
      toast.error(color ? t("Could not join the game.") : t("Could not create the match."));
    } else if (Result.isFailure(result)) {
      toast.error(translateError(result.failure));
    } else {
      if (color && isPlayerColorId(color)) setColorId(color);
      startTransition(() => prefetchAndPushGameMatch(router, result.success.matchId));
    }
  });

  const transport = useRef<{ revision: number; result: Promise<JoinedMatch | undefined> } | null>(
    null,
  );
  const send = useEffectEvent(async (signal: AbortSignal) => {
    const { ready, revision } = state;
    if (!ready) return;
    if (transport.current?.revision !== revision) {
      const request = "join" in ready ? joinMatch(ready.join.body) : createMatch(ready.create.body);
      transport.current = { revision, result: request.catch(() => undefined) };
    }
    const result = await transport.current.result;
    if (!signal.aborted) finish(result, revision);
  });
  const attempt = state.ready ? state.revision : null;
  useEffect(() => {
    if (attempt === null) {
      transport.current = null;
      return undefined;
    }
    const controller = new AbortController();
    void send(controller.signal);
    return () => controller.abort();
  }, [attempt]);

  return {
    name,
    setName,
    joinCode,
    setJoinCode: (code: string) => setJoinCode(normalizeCode(code)),
    view,
    setColorId,
    sessionId,
    openJoin: () => dispatch({ kind: "open" }),
    cancelJoin: () => {
      dispatch({ kind: "cancel" });
      void setJoinCode(null);
    },
    submit,
  };
}
