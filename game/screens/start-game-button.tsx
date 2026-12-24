"use client";

import { LazyMotion, domAnimation, m } from "motion/react";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useActionState } from "react";

import { useMatchRequest } from "@/game/client/match-connection-provider";
import { useMatchCommand } from "@/game/hooks/use-match-command";
import { Button } from "@/shared/ui/button";

export interface StartGameButtonProps {
  version: number;
  isHost: boolean;
  playerCount: number;
}

export function StartGameButton({ version, isHost, playerCount }: StartGameButtonProps) {
  const request = useMatchRequest();
  const t = useExtracted("StartGameButton");
  const { isPending, send } = useMatchCommand();
  const [, startGame, isSubmitting] = useActionState(async () => {
    await send(
      () => request({ type: "START_MATCH", expectedVersion: version }),
      t("Could not start the game."),
    );
    return null;
  }, null);

  if (!isHost) {
    return null;
  }

  return (
    <LazyMotion features={domAnimation}>
      <m.form
        action={startGame}
        whileTap={{ scale: 0.97 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
      >
        <Button type="submit" disabled={isPending || isSubmitting || playerCount < 2} size="pill">
          <PlayIcon className="size-4" />
          {isSubmitting ? t("Starting...") : t("Start Game")}
        </Button>
      </m.form>
    </LazyMotion>
  );
}
