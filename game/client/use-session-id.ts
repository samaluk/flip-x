"use client";

import * as Schema from "effect/Schema";
import { useEffect, useState, useSyncExternalStore } from "react";

import { callEngine } from "@/game/logic/wasm-module";
import { Identifier } from "@/game/protocol/match-protocol";

// Players keep their seats across releases because this key never changes.
const key = "flip-x.anonymous-session-id";
const denied = Symbol("denied");
const isIdentifier = Schema.is(Identifier);
const decode = Schema.decodeUnknownSync(
  Schema.Struct({
    session: Schema.Struct({ plan: Schema.Literals(["wait", "use", "create", "blocked"]) }),
  }),
);

function read() {
  try {
    const stored = window.localStorage.getItem(key);
    return stored === null || isIdentifier(stored) ? stored : denied;
  } catch {
    return denied;
  }
}

function plan(value: ReturnType<typeof read> | undefined, attempted: boolean) {
  const observation =
    value === undefined
      ? "server"
      : value === denied
        ? "denied"
        : value === null
          ? "missing"
          : "stored";
  return decode(callEngine({ session: { observation, attempted } })).session.plan;
}

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(key, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(key, refresh);
  };
}

function refreshSession() {
  window.dispatchEvent(new Event(key));
}

// Re-read under the origin lock in case another tab just created the player.
async function initialize(signal: AbortSignal) {
  const save = () => {
    if (signal.aborted || plan(read(), false) !== "create") return;
    window.localStorage.setItem(key, crypto.randomUUID());
  };
  if (navigator.locks) await navigator.locks.request(key, { signal }, save);
  else save();
}

export function useSessionId() {
  const stored = useSyncExternalStore(subscribe, read, () => undefined);
  const [attempted, setAttempted] = useState(false);
  const action = plan(stored, attempted);
  useEffect(() => {
    if (action !== "create") return undefined;
    const controller = new AbortController();
    const complete = () => {
      if (controller.signal.aborted) return;
      setAttempted(true);
      refreshSession();
    };
    void initialize(controller.signal).then(complete, complete);
    return () => controller.abort();
  }, [action]);
  return {
    sessionId: action === "use" && typeof stored === "string" ? stored : undefined,
    blocked: action === "blocked",
    retry: () => {
      setAttempted(false);
      refreshSession();
    },
  };
}
