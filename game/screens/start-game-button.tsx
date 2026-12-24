"use client";

import { LazyMotion, domAnimation, m } from "motion/react";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useActionState } from "react";

import refs from "@/confect/_generated/refs";
import { useMatchCommand } from "@/game/hooks/use-match-command";
import { Button } from "@/shared/ui/button";
import { useSessionConfectMutation } from "@/shared/lib/confect-hooks";

export interface StartGameButtonProps {
  matchId: string;
  version: number;
  isHost: boolean;
  playerCount: number;
}

export function StartGameButton({ matchId, version, isHost, playerCount }: StartGameButtonProps) {
  const startMatch = useSessionConfectMutation(refs.public.matches.startMatch);
  const t = useExtracted("StartGameButton");
  const { isPending, send } = useMatchCommand();
  const [, startGame, isSubmitting] = useActionState(async () => {
    await send(
      () =>
        startMatch({
          matchId,
          expectedVersion: version,
          idempotencyKey: crypto.randomUUID(),
        }),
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
