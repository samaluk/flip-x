"use client";
import { useExtracted } from "next-intl";
import { useMatchCommand } from "@/game/hooks/use-match-command";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { View } from "@/game/ui/view";

export function GameSettingsPanel({ snapshot }: { snapshot: MatchSnapshot }) {
  const { isPending, send } = useMatchCommand();
  const t = useExtracted("GameSettings");
  const failure = t("Could not update game settings.");
  const { version, settings } = snapshot;
  return (
    <View
      request={{ panel: { snapshot, settings, busy: isPending } }}
      bindings={{
        dispatch: (target, value) =>
          void send({ kind: "setting", version, target, value }, failure),
      }}
    />
  );
}
