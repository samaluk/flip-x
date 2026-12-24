"use client";

import { useSyncExternalStore } from "react";

// why: players keep their seats across releases because this key never changes.
const SESSION_STORAGE_KEY = "flip-x.anonymous-session-id";

const neverChanges = () => () => {};

function readSessionId() {
  const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
  if (existing) {
    return existing;
  }
  const created = crypto.randomUUID();
  window.localStorage.setItem(SESSION_STORAGE_KEY, created);
  return created;
}

/** The secret that identifies this browser's player. Undefined while rendering on the server. */
export function useSessionId(): string | undefined {
  return useSyncExternalStore(neverChanges, readSessionId, () => undefined);
}
