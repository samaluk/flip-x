"use client";

import { createContext, type ReactNode, use, useRef, useTransition } from "react";

import { useMatchRequest } from "@/game/client/match-connection-provider";
import { interact, type Interaction } from "@/game/client/screen";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import { toastResultMutationFailure } from "@/shared/lib/result-mutation-toast";

type MatchCommands = {
  isPending: boolean;
  send: (input: Interaction, missingMessage: string) => Promise<void>;
};

const MatchCommandContext = createContext<MatchCommands | null>(null);

/**
 * Sends one command at a time for the match on screen. The match always sends the new table before
 * its reply, so once a command is answered the screen shows what the next one will act on.
 */
function useMatchCommands(): MatchCommands {
  const [isPending, startTransition] = useTransition();
  const { translateToast: translateError } = useAppErrors();
  const request = useMatchRequest();
  const inFlight = useRef(false);

  async function send(input: Interaction, missingMessage: string) {
    const command = interact(input, inFlight.current);
    if (!command) {
      return;
    }
    inFlight.current = true;
    const options = { missingMessage, translateError };
    const delivered = toastResultMutationFailure(request(command), options).finally(() => {
      inFlight.current = false;
    });
    startTransition(async () => {
      await delivered;
    });
    await delivered;
  }

  return { isPending, send };
}

export function MatchCommandProvider({ children }: { children: ReactNode }) {
  const commands = useMatchCommands();
  return <MatchCommandContext value={commands}>{children}</MatchCommandContext>;
}

export function useMatchCommand() {
  const commands = use(MatchCommandContext);
  if (!commands) {
    throw new Error("useMatchCommand needs a MatchCommandProvider");
  }
  return commands;
}
