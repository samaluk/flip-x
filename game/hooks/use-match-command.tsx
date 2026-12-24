"use client";

import * as Result from "effect/Result";
import { createContext, type ReactNode, use, useRef, useTransition } from "react";

import type { MatchSnapshot } from "@/game/logic/view-models";
import type { AppError } from "@/shared/lib/errors/domain";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import { toastResultMutationFailure } from "@/shared/lib/result-mutation-toast";

type MatchReply = Result.Result<Pick<MatchSnapshot, "version">, AppError>;

type MatchCommands = {
  isPending: boolean;
  send: (command: () => Promise<MatchReply>, missingMessage: string) => Promise<void>;
};

const MatchCommandContext = createContext<MatchCommands | null>(null);

function serverVersion(reply: MatchReply | null) {
  if (reply && Result.isSuccess(reply)) {
    return reply.success.version;
  }
  return reply?.failure._tag === "StaleGameState" ? reply.failure.actualVersion : null;
}

/**
 * Sends one command at a time for the match on screen. A reply can arrive before React shows the
 * version it reports, so a screen older than the last reply waits for the live update instead of
 * sending anything.
 */
function useMatchCommands(version: number): MatchCommands {
  const [isPending, startTransition] = useTransition();
  const { translateToast: translateError } = useAppErrors();
  const inFlight = useRef(false);
  const repliedVersion = useRef(version);

  async function deliver(command: () => Promise<MatchReply>, missingMessage: string) {
    const reply = await toastResultMutationFailure(command(), { missingMessage, translateError });
    repliedVersion.current = serverVersion(reply) ?? repliedVersion.current;
  }

  async function send(command: () => Promise<MatchReply>, missingMessage: string) {
    if (inFlight.current || version < repliedVersion.current) {
      return;
    }
    inFlight.current = true;
    const delivered = deliver(command, missingMessage).finally(() => {
      inFlight.current = false;
    });
    startTransition(() => delivered);
    await delivered;
  }

  return { isPending, send };
}

export function MatchCommandProvider({
  version,
  children,
}: {
  version: number;
  children: ReactNode;
}) {
  const commands = useMatchCommands(version);
  return <MatchCommandContext value={commands}>{children}</MatchCommandContext>;
}

export function useMatchCommand() {
  const commands = use(MatchCommandContext);
  if (!commands) {
    throw new Error("useMatchCommand needs a MatchCommandProvider");
  }
  return commands;
}
