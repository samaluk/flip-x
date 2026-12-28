import { useEntryTransport } from "@/game/hooks/use-entry-transport";
import { parseAsString, useQueryState } from "nuqs";
import { useExtracted } from "next-intl";
import { startTransition, useEffect, useReducer } from "react";
import { toast } from "@/shared/ui/toast-queue";

import { createMatch, findLobby, joinMatch } from "@/game/client/match-server";
import { lobbyNotFound } from "@/shared/lib/errors/domain";
import { isPlayerColorId } from "@/shared/lib/player-colors";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import { readLobbyCode } from "@/game/logic/lobby-code";
import { setupScreen, updateHome } from "@/game/client/setup";
import { usePlayerLocalPrefs } from "@/shared/lib/use-player-local-prefs";
import { prefetchAndPushGameMatch } from "@/shared/i18n/match-navigation";
import { useRouter } from "@/shared/i18n/navigation";
import { useSessionId } from "@/game/client/use-session-id";

const normalizeCode = (value: string) => readLobbyCode(value).normalized;

function useHomeLobbyState(session: string | undefined) {
  const [joinCode, setJoinCode] = useQueryState("code", {
    ...parseAsString,
    parse: normalizeCode,
    serialize: normalizeCode,
  });
  const [state, dispatch] = useReducer(updateHome, joinCode, (code) =>
    updateHome(undefined, { kind: "init", code, session }),
  );
  if (state.viewer !== (session ?? null)) dispatch({ kind: "session", session });
  else if (state.lobby !== joinCode) dispatch({ kind: "code", code: joinCode });
  return { joinCode, setJoinCode, state, dispatch };
}

export function useHomeMatchSetup() {
  const router = useRouter();
  const { sessionId, blocked, retry } = useSessionId();
  const { name: savedName, setName, colorId, setColorId } = usePlayerLocalPrefs();
  const { joinCode, setJoinCode, state, dispatch } = useHomeLobbyState(sessionId);
  const t = useExtracted("MatchSetup");
  const { translateToast: translateError } = useAppErrors();

  const name = state.draft ?? savedName;
  const view = setupScreen({ ...state, name, color: colorId, session: sessionId, code: joinCode });
  const { lookup } = view;

  useEntryTransport(
    state,
    dispatch,
    state.ready,
    (ready) => ("join" in ready ? joinMatch(ready.join.body) : createMatch(ready.create.body)),
    (effects) => {
      if (effects.name !== null) setName(effects.name);
      if (effects.color && isPlayerColorId(effects.color)) setColorId(effects.color);
      if (effects.toast) {
        const messages = {
          empty: t("Please enter your name."),
          too_long: t("Name must be 20 characters or less."),
          no_session: t("Session not available."),
          code: t("Please enter a 4-character code."),
          join: t("Could not join the game."),
          create: t("Could not create the match."),
          missing: translateError(lobbyNotFound()),
        };
        toast.error(messages[effects.toast]);
      }
      if (effects.failure) toast.error(translateError(effects.failure));
      const matchId = effects.navigate;
      if (matchId) startTransition(() => prefetchAndPushGameMatch(router, matchId));
    },
  );

  useEffect(() => {
    if (!lookup || !sessionId) return undefined;
    const controller = new AbortController();
    const revision = state.revision;
    void findLobby(lookup, sessionId, controller.signal)
      .catch(() => undefined)
      .then((lobby) => {
        if (controller.signal.aborted) return;
        dispatch({
          kind: "found",
          revision,
          code: lookup,
          used: lobby?.usedColorIds,
          missing: lobby === null,
          matchId: lobby?.matchId,
          id: crypto.randomUUID(),
        });
      });
    return () => controller.abort();
  }, [lookup, sessionId, state.revision, dispatch]);

  return {
    name,
    setName: (value: string) => dispatch({ kind: "edit", name: value }),
    joinCode,
    setJoinCode: (code: string) => setJoinCode(normalizeCode(code)),
    view,
    setColorId,
    sessionId,
    blocked,
    retry,
    openJoin: () => dispatch({ kind: "open" }),
    cancelJoin: () => {
      dispatch({ kind: "cancel" });
      void setJoinCode(null);
    },
    submit: () => dispatch({ kind: "submit", revision: state.revision, name, color: colorId }),
  };
}
