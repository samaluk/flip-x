"use client";
import { interact } from "@/game/client/screen";

import { LazyMotion, domAnimation, m } from "motion/react";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useActionState } from "react";

import { useMatchRequest } from "@/game/client/match-connection-provider";
import { useMatchCommand } from "@/game/hooks/use-match-command";
import { Button } from "@/shared/ui/button";

export interface StartGameButtonProps {
  version: number;
  disabled: boolean;
}

export function StartGameButton({ version, disabled }: StartGameButtonProps) {
  const request = useMatchRequest();
  const t = useExtracted("StartGameButton");
  const { isPending, send } = useMatchCommand();
  const [, startGame, isSubmitting] = useActionState(async () => {
    await send(() => request(interact({ kind: "start", version })), t("Could not start the game."));
    return null;
  }, null);

  return (
    <LazyMotion features={domAnimation}>
      <m.form
        action={startGame}
        whileTap={{ scale: 0.97 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
      >
        <Button type="submit" disabled={isPending || isSubmitting || disabled} size="pill">
          <PlayIcon className="size-4" />
          {isSubmitting ? t("Starting...") : t("Start Game")}
        </Button>
      </m.form>
    </LazyMotion>
  );
}
