import * as Result from "effect/Result";
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";

import type { updateHome } from "@/game/client/setup";
import type { AppError } from "@/shared/lib/errors/domain";

type Reply = Result.Result<{ matchId: string } | { version: number }, AppError>;
function completion(result: Reply | undefined) {
  if (!result) return {};
  if (Result.isFailure(result)) return { failure: result.failure };
  const { success } = result;
  return { accepted: true, matchId: "matchId" in success ? success.matchId : undefined };
}

// A hidden Activity can detach and reattach its effects while the command is in flight.
// Keep one promise per form and revision, and deliver only to the attached form.
export function useEntryTransport<Command>(
  state: ReturnType<typeof updateHome>,
  dispatch: (event: Parameters<typeof updateHome>[1]) => void,
  command: Command | null,
  request: (
    command: Command,
  ) => Promise<Result.Result<{ matchId: string } | { version: number }, AppError>>,
  apply: (effects: ReturnType<typeof updateHome>["effects"]) => void,
) {
  const onEffects = useEffectEvent(apply);
  const applied = useRef<ReturnType<typeof updateHome>["effects"] | null>(null);
  useLayoutEffect(() => {
    if (applied.current === state.effects) return;
    applied.current = state.effects;
    onEffects(state.effects);
  }, [state.effects]);

  const transport = useRef<{ revision: number; result: Promise<Reply | undefined> } | null>(null);
  const send = useEffectEvent(async (revision: number, signal: AbortSignal) => {
    if (!command) return;
    if (transport.current?.revision !== revision) {
      transport.current = { revision, result: request(command).catch(() => undefined) };
    }
    const result = await transport.current.result;
    if (signal.aborted) return;
    dispatch({ kind: "finish", revision, ...completion(result) });
  });
  const attempt = command ? state.revision : null;
  useEffect(() => {
    if (attempt === null) {
      transport.current = null;
      return undefined;
    }
    const controller = new AbortController();
    void send(attempt, controller.signal);
    return () => controller.abort();
  }, [attempt]);
}
