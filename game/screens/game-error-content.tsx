"use client";

import { View } from "@/game/ui/view";
import { useEffect } from "react";
import { usePostHog } from "@posthog/next";

export type GameErrorContentProps = {
  error: Error;
  retry: () => void;
  locale: string;
  matchId: string;
};

export function GameErrorContent({ error, retry, locale, matchId }: GameErrorContentProps) {
  const posthog = usePostHog();

  useEffect(() => {
    console.error(error);
    if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) {
      return;
    }

    posthog.captureException(error, {
      locale,
      matchId,
      route: "/[locale]/game/[matchId]",
    });
  }, [error, locale, matchId, posthog]);

  return (
    <View request={{ errorPage: { message: error.message } }} bindings={{ click: { retry } }} />
  );
}
