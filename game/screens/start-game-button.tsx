"use client";

import { LazyMotion, domAnimation } from "motion/react";

import { useExtracted } from "next-intl";
import { useActionState } from "react";

import { useMatchCommand } from "@/game/hooks/use-match-command";
import { View } from "@/game/ui/view";

export interface StartGameButtonProps {
  version: number;
  disabled: boolean;
}

export function StartGameButton({ version, disabled }: StartGameButtonProps) {
  const t = useExtracted("StartGameButton");
  const { isPending, send } = useMatchCommand();
  const [, startGame, isSubmitting] = useActionState(async () => {
    await send({ kind: "start", version }, t("Could not start the game."));
    return null;
  }, null);

  return (
    <LazyMotion features={domAnimation}>
      <View
        request={{ startButton: { disabled: isPending || disabled, pending: isSubmitting } }}
        bindings={{ submit: { start: startGame } }}
      />
    </LazyMotion>
  );
}
