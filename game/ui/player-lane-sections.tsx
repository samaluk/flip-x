"use client";

import { CrosshairIcon, RefreshCwIcon, UserIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import type { HandView } from "@/game/client/hand";

import { FlipXCard, type FlipXCardProps } from "@/game/ui/flip-x-card";
import type { SnapshotPlayer } from "@/game/ui/player-lane-compare";
import { Badge } from "@/shared/ui/badge";
import { assertNever, cn } from "@/shared/lib/utils";
import { Avatar, AvatarBadge, AvatarFallback } from "@/shared/ui/avatar";
import { getPlayerColor, playerInitials } from "@/shared/lib/player-colors";

function PlayerLaneBadges({
  badges,
  remaining,
}: {
  badges: HandView["badges"];
  remaining: number | null;
}) {
  const t = useExtracted("PlayerLane");
  const elements = {
    busted: (
      <Badge key="busted" variant="destructive" className="max-w-full">
        {t("Busted")}
      </Badge>
    ),
    banked: (
      <Badge key="banked" variant="secondary" className="max-w-full">
        {t("Banked")}
      </Badge>
    ),
    frozen: (
      <Badge key="frozen" variant="secondary" className="max-w-full">
        {t("Frozen")}
      </Badge>
    ),
    scored: (
      <Badge key="scored" variant="secondary" className="max-w-full">
        {t("Scored")}
      </Badge>
    ),
    waiting: (
      <Badge key="waiting" variant="outline" className="max-w-full">
        {t("Waiting")}
      </Badge>
    ),
    dealer: (
      <Badge key="dealer" variant="default">
        {t("Dealer")}
      </Badge>
    ),
    you: (
      <Badge key="you" variant="soft">
        {t("You")}
      </Badge>
    ),
    online: (
      <Badge key="online" variant="secondary">
        {t("Online")}
      </Badge>
    ),
    self: (
      <Badge key="self" variant="outline">
        <UserIcon className="size-3" />
        {t("Self")}
      </Badge>
    ),
    incoming: (
      <Badge key="incoming" variant="destructive">
        <CrosshairIcon className="size-3" />
        {t("Incoming")}
      </Badge>
    ),
    draw: (
      <Badge key="draw" variant="outline">
        <RefreshCwIcon className="size-3 animate-spin" />
        {t("{count} to draw", { count: String(remaining) })}
      </Badge>
    ),
  };
  return (
    <div className="flex w-full flex-wrap gap-1">{badges.map((badge) => elements[badge])}</div>
  );
}

function PlayerIdentity({ player, compact }: { player: SnapshotPlayer; compact: boolean }) {
  const t = useExtracted("PlayerLane");
  const playerColor = getPlayerColor(player.colorId, player.seatIndex);
  const initials = playerInitials(player.displayName);

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar size="lg" className={compact ? "size-11" : "size-14"}>
        {/* Theme swatch tokens are selected from a closed PlayerColorId map. */}
        {/* oxlint-disable-next-line shadcn/require-static-classes */}
        <AvatarFallback className={playerColor.swatchClass}>{initials}</AvatarFallback>
        {player.isOnline ? <AvatarBadge /> : null}
      </Avatar>

      <div className="min-w-0 flex-1 text-start">
        <h3 className="truncate font-heading text-sm leading-5 font-medium tracking-tight text-foreground">
          {player.displayName}
        </h3>
        <div className="truncate text-xs leading-4 text-muted-foreground tabular-nums">
          {t("Total score {score}", { score: String(player.totalScore) })}
        </div>
      </div>
    </div>
  );
}

function PointsAtRisk({ pointsAtRisk }: { pointsAtRisk: number }) {
  const t = useExtracted("PlayerLane");

  return (
    <div className="flex items-end justify-between gap-2 rounded-md border border-border/55 bg-card/55 px-2 py-1.5">
      <div className="min-w-0 text-xs leading-4 text-muted-foreground">{t("Points at risk")}</div>
      <div className="text-lg leading-5 font-semibold text-foreground tabular-nums">
        {pointsAtRisk}
      </div>
    </div>
  );
}

export function PlayerLaneSidebar({
  player,
  compact,
  badges,
  flip3Remaining,
}: {
  player: SnapshotPlayer;
  compact: boolean;
  badges: HandView["badges"];
  flip3Remaining: number | null;
}) {
  return (
    <aside
      className={cn(
        "flex min-w-0 shrink-0 flex-col gap-2.5 rounded-lg border border-border/70 bg-background/35 p-2.5 shadow-sm",
        compact ? "sm:w-30" : "sm:w-39",
      )}
    >
      <PlayerIdentity player={player} compact={compact} />
      <PointsAtRisk pointsAtRisk={player.pointsAtRisk} />
      <PlayerLaneBadges badges={badges} remaining={flip3Remaining} />
    </aside>
  );
}

function face(card: HandView["cards"][number]["card"]): FlipXCardProps {
  switch (card.type) {
    case "number":
      return { kind: card.type, label: card.label, numberValue: card.numberValue };
    case "modifier":
      return { kind: card.type, label: card.label, modifierValue: card.modifierValue };
    case "action":
      return { kind: card.type, label: card.label, actionKind: card.actionKind };
    default:
      return assertNever(card);
  }
}

export function PlayerLaneCardStack({
  hand,
  dealingIdSet,
  compact,
  disableCardFlip3d,
}: {
  hand: HandView;
  dealingIdSet: ReadonlySet<string>;
  compact: boolean;
  disableCardFlip3d: boolean;
}) {
  const cardRow = (
    <div
      className={cn(
        "flex min-w-0 flex-wrap content-start items-start",
        compact ? "gap-1.5" : "gap-2.5 sm:gap-3",
      )}
    >
      {hand.cards.map(({ card, active, variant }) => (
        <FlipXCard
          key={card.id}
          {...face(card)}
          active={active}
          variant={variant}
          dealing={!variant && dealingIdSet.has(card.id)}
          stateAnimation={hand.pose}
          compact={compact}
          disableFlip3d={disableCardFlip3d}
        />
      ))}
    </div>
  );

  return <div className="min-w-0 flex-1 pbe-1">{cardRow}</div>;
}
