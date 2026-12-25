"use client";

import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

import { MatchConnection, type MatchReply } from "@/game/client/match-connection";
import { MATCH_SERVER_URL } from "@/game/client/match-server";
import type { MatchRequest } from "@/game/protocol/match-protocol";

export type SendMatchRequest = (request: MatchRequest) => Promise<MatchReply>;

const MatchConnectionContext = createContext<MatchConnection | null>(null);
const MatchRequestContext = createContext<SendMatchRequest | null>(null);

/** Keeps one live connection to a match while its page is open. Give it the match id as `key`. */
export function MatchConnectionProvider({
  matchId,
  sessionId,
  children,
}: {
  matchId: string;
  sessionId: string;
  children: ReactNode;
}) {
  const [connection] = useState(() => new MatchConnection(MATCH_SERVER_URL, matchId, sessionId));

  useEffect(() => {
    const resumeWhenShown = () => {
      if (document.visibilityState !== "hidden") {
        connection.resume();
      }
    };
    connection.connect();
    window.addEventListener("online", connection.reconnect);
    document.addEventListener("visibilitychange", resumeWhenShown);
    return () => {
      window.removeEventListener("online", connection.reconnect);
      document.removeEventListener("visibilitychange", resumeWhenShown);
      connection.disconnect();
    };
  }, [connection]);

  return (
    <MatchConnectionContext value={connection}>
      <MatchRequestProvider send={connection.request}>{children}</MatchRequestProvider>
    </MatchConnectionContext>
  );
}

export function MatchRequestProvider({
  send,
  children,
}: {
  send: SendMatchRequest;
  children: ReactNode;
}) {
  return <MatchRequestContext value={send}>{children}</MatchRequestContext>;
}

export function useMatchView() {
  const connection = use(MatchConnectionContext);
  if (!connection) {
    throw new Error("useMatchView needs a MatchConnectionProvider");
  }
  return useSyncExternalStore(connection.subscribe, connection.getView, connection.getView);
}

export function useMatchRequest() {
  const send = use(MatchRequestContext);
  if (!send) {
    throw new Error("useMatchRequest needs a MatchConnectionProvider");
  }
  return send;
}
