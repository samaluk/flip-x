"use client";

import { BanIcon, HandIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";

import { Button } from "@/shared/ui/button";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { renderTable, type TableScreen } from "@/game/client/screen";

export function TurnControls({
  snapshot,
  phase = renderTable(snapshot).controls,
  onHit,
  onStay,
  onStartNextRound,
}: {
  snapshot: MatchSnapshot;
  phase?: TableScreen["controls"];
  onHit: () => void;
  onStay: () => void;
  onStartNextRound: () => void;
}) {
  const t = useExtracted("TurnControls");
  const { name, prompt, hint, buttons } = phase;
  const actions = {
    hit: { Icon: HandIcon, onClick: onHit },
    stay: { Icon: BanIcon, onClick: onStay },
    next: { Icon: SparklesIcon, onClick: onStartNextRound },
  };
  const labels = {
    hit: () => t("Hit for {name}", { name }),
    stay: () => t("Stay for {name}", { name }),
    draw: () => t("Draw ({count})", { count: String(phase.count) }),
    drawing: () => t("Drawing..."),
    staying: () => t("Staying..."),
    next: () => t("Start next round"),
    join: () => t("Join the game from this device to play."),
    wait: () => t("Waiting for {name}.", { name }),
    choose: () => t("Click a player lane to select target"),
    freeze: () => t("Choose who banks their points and freezes out of the round."),
    flip: () => t("Choose who must keep drawing until three cards resolve."),
    freezing: () => t("Freeze being resolved..."),
    flipping: () => t("Flip 3 being resolved..."),
  };
  if (!prompt && !buttons.length) return null;
  return (
    <div
      className={
        prompt
          ? "flex flex-col gap-2 rounded-xl border border-border bg-muted/30 p-4"
          : "flex flex-wrap items-center gap-3"
      }
    >
      {prompt && <div className="text-sm text-muted-foreground">{labels[prompt]()}</div>}
      {buttons.map(({ action, label, disabled }) => {
        const { Icon, onClick } = actions[action];
        return (
          <Button
            key={action}
            onClick={onClick}
            disabled={disabled}
            size="pill"
            variant={action === "stay" ? "outline" : "default"}
          >
            <Icon />
            {labels[label]()}
          </Button>
        );
      })}
      {hint && (
        <div
          className="text-xs text-muted-foreground"
          aria-live={phase.announce ? "polite" : undefined}
        >
          {labels[hint]()}
        </div>
      )}
    </div>
  );
}
