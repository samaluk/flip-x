"use client";

import { useRef, useTransition } from "react";

import { useMatchRequest } from "@/game/client/match-connection-provider";
import { interact, type Interaction } from "@/game/client/screen";
import { useAppErrors } from "@/shared/lib/errors/use-app-errors";
import { toastResultMutationFailure } from "@/shared/lib/result-mutation-toast";

/**
 * Sends one command at a time for the match on screen. The match always sends the new table before
 * its reply, so once a command is answered the screen shows what the next one will act on.
 */
export function useMatchCommands() {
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
