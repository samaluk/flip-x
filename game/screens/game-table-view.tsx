"use client";

import {
  AlertTriangleIcon,
  CircleDotIcon,
  RefreshCwIcon,
  TrophyIcon,
  UserRoundIcon,
  UsersIcon,
} from "lucide-react";
import { LazyMotion, domAnimation, m } from "motion/react";
import type { Variants } from "motion/react";
import { useExtracted } from "next-intl";
import { type ReactNode, useState } from "react";

import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { useLatestRoundEventBody } from "@/game/ui/use-round-event-format";
import { PlayerLane } from "@/game/ui/player-lane";
import { RoundHistoryTable } from "@/game/ui/round-history-table";
import { ScoreSummary } from "@/game/ui/score-summary";
import { TurnControls } from "@/game/ui/turn-controls";
import { renderTable, type TableScreen } from "@/game/client/screen";
import { cn } from "@/shared/lib/utils";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/shared/ui/accordion";
import { Card, CardContent } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";

const listStagger: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
};

const listItem: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 120, damping: 20 },
  },
};

export type GameTableViewProps = {
  snapshot: MatchSnapshot;
  isPending?: boolean;
  onHit: () => void;
  onStay: () => void;
  onResolveAction: (targetPlayerId: string) => void;
  onStartNextRound: () => void;
  /**
   * Flat card faces (no CSS 3D flip). Use for headless screenshots where preserve-3d is unreliable;
   * Motion is handled separately via MotionGlobalConfig.skipAnimations in browser tests.
   */
  disableCardFlip3d?: boolean;
  /**
   * Disable layout projection on player rows. Headless element screenshots can otherwise include a
   * tall transparent tail (composited white) below real content.
   */
  freezeLaneLayout?: boolean;
};

export function GameTableView({
  snapshot,
  isPending = false,
  onHit,
  onStay,
  onResolveAction,
  onStartNextRound,
  disableCardFlip3d = false,
  freezeLaneLayout = false,
}: GameTableViewProps) {
  const latestBody = useLatestRoundEventBody(snapshot.latestEvent);

  const t = useExtracted("GameTable");
  const screen = renderTable(snapshot, isPending);
  const controls = (
    <TurnControls
      snapshot={snapshot}
      phase={screen.controls}
      onHit={onHit}
      onStay={onStay}
      onStartNextRound={onStartNextRound}
    />
  );
  const lane = ({ index, ...props }: TableScreen["opponents"][number]) => (
    <PlayerLane
      player={snapshot.players[index]}
      {...props}
      onSelectTarget={onResolveAction}
      disableCardFlip3d={disableCardFlip3d}
    />
  );
  const panels = {
    hud: <GameTableHud key="hud" snapshot={snapshot} screen={screen} latestBody={latestBody} />,
    opponents: (
      <GameTableOpponentsSection
        key="opponents"
        screen={screen}
        snapshot={snapshot}
        laneFor={lane}
        freezeLaneLayout={freezeLaneLayout}
      />
    ),
    hand: (
      <section key="hand" aria-label={t("Your hand")} className="space-y-2">
        <div className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t("Your hand")}
        </div>
        {screen.viewer && lane(screen.viewer)}
      </section>
    ),
    history: <RoundHistorySection key="history" snapshot={snapshot} />,
    desktop: <TurnControlsDesktop key="desktop" controls={controls} />,
    mobile: <TurnControlsMobile key="mobile" controls={controls} />,
  };
  return (
    <LazyMotion features={domAnimation}>
      <div className="flex flex-col gap-4 pbe-4">{screen.table.map((panel) => panels[panel])}</div>
    </LazyMotion>
  );
}

function TurnControlsDesktop({ controls }: { controls: ReactNode }) {
  const t = useExtracted("GameTable");

  return (
    <section
      aria-label={t("Turn actions")}
      className="surface-elevated hidden rounded-2xl px-4 py-3 lg:block"
    >
      {controls}
    </section>
  );
}

function TurnControlsMobile({ controls }: { controls: ReactNode }) {
  const t = useExtracted("GameTable");

  return (
    <section
      aria-label={t("Turn actions")}
      className="sticky inset-be-0 z-30 max-h-svh overflow-y-auto border-bs border-border bg-background/95 px-4 py-3 backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto max-w-5xl">{controls}</div>
    </section>
  );
}

type HudPlayer = MatchSnapshot["players"][number];

function GameTableHud({
  snapshot,
  screen,
  latestBody,
}: {
  snapshot: MatchSnapshot;
  screen: TableScreen;
  latestBody: string;
}) {
  const t = useExtracted("GameTable");
  const winner = screen.winner === null ? undefined : snapshot.players[screen.winner];
  const activePlayer = screen.active === null ? undefined : snapshot.players[screen.active];
  const viewerPlayer = screen.viewer ? snapshot.players[screen.viewer.index] : undefined;
  const points = String(winner?.totalScore);
  const announcements = {
    won: () => t("You win the match with {points} points!", { points }),
    winner: () =>
      t("{name} wins the match with {points} points!", { name: winner?.displayName ?? "", points }),
    over: () => t("The match is over."),
    scored: () => t("The round is scored and ready for the next deal."),
    deciding: () =>
      t("{name} is deciding whether to push or bank points.", {
        name: activePlayer?.displayName ?? "",
      }),
    waiting: () => t("Waiting for the next resolution."),
  };
  const text = announcements[screen.announcement]();
  const matchResult = snapshot.status === "completed" ? text : null;
  return (
    <section
      aria-label={t("Match {id}", { id: snapshot.matchId.slice(0, 8) })}
      className="surface-elevated overflow-hidden rounded-2xl text-foreground"
    >
      <MatchHeader
        snapshot={snapshot}
        isPending={screen.pending}
        activePlayer={activePlayer}
        winner={winner}
      />
      <div className="grid gap-3 border-bs border-border px-4 py-2.5 sm:grid-cols-2 sm:px-5">
        <TableCall callText={text} matchResult={matchResult} viewerPlayer={viewerPlayer} />
        <LatestResolution
          latestBody={latestBody}
          latestPlayerNames={snapshot.latestEvent?.playerNames}
        />
      </div>
    </section>
  );
}

type MatchHeaderProps = {
  snapshot: MatchSnapshot;
  isPending: boolean;
  activePlayer: HudPlayer | undefined;
  winner: HudPlayer | undefined;
};

function MatchHeader({ snapshot, isPending, activePlayer, winner }: MatchHeaderProps) {
  const t = useExtracted("GameTable");
  const matchComplete = snapshot.status === "completed";

  let matchStatus: string;
  switch (snapshot.status) {
    case "setup":
      matchStatus = t("setup");
      break;
    case "in_progress":
      matchStatus = t("in progress");
      break;
    case "completed":
      matchStatus = t("completed");
      break;
    default: {
      const exhaustiveCheck: never = snapshot.status;
      matchStatus = exhaustiveCheck;
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        {matchComplete ? (
          <TrophyIcon className="size-5 shrink-0 text-primary" aria-hidden />
        ) : (
          <CircleDotIcon className="size-5 shrink-0 text-primary" aria-hidden />
        )}
        <div className="flex min-w-0 flex-col leading-tight">
          <h1 className="truncate font-heading text-sm font-medium tracking-tight text-foreground sm:text-base">
            {t("Match {id}", { id: snapshot.matchId.slice(0, 8) })}
          </h1>
          <span className="text-xs text-muted-foreground">
            {t("Round {round} of a race to {target} points.", {
              round: String(snapshot.currentRoundNumber),
              target: String(snapshot.targetScore),
            })}
          </span>
        </div>
      </div>

      <div className="ms-auto flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" data-slot="match-status" data-status={snapshot.status}>
          {matchStatus}
        </Badge>
        <Badge variant="outline" className="hidden sm:inline-flex">
          {t("Dealer position {n}", { n: String(snapshot.dealerSeat + 1) })}
        </Badge>
        {winner ? (
          <Badge variant="default" className="max-w-48" data-slot="match-winner">
            <TrophyIcon className="size-3" aria-hidden />
            <span className="truncate">{t("Winner: {name}", { name: winner.displayName })}</span>
          </Badge>
        ) : null}
        {activePlayer ? (
          <Badge variant="default" className="max-w-48">
            <UserRoundIcon className="size-3" aria-hidden />
            <span className="truncate">
              {t("Turn: {name}", { name: activePlayer.displayName })}
            </span>
          </Badge>
        ) : null}
        {isPending ? (
          <Badge variant="secondary" aria-live="polite">
            <RefreshCwIcon className="size-3 animate-spin" aria-hidden />
            <span className="hidden sm:inline">{t("Updating")}</span>
          </Badge>
        ) : null}
      </div>
    </div>
  );
}

type TableCallProps = {
  callText: string;
  matchResult: string | null;
  viewerPlayer: HudPlayer | undefined;
};

function TableCall({ callText, matchResult, viewerPlayer }: TableCallProps) {
  const t = useExtracted("GameTable");

  return (
    <div className="space-y-0.5">
      <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {t("Table call")}
      </div>
      <div className="text-sm leading-snug text-foreground">
        <span aria-live="polite" data-slot="match-result">
          {matchResult}
        </span>
        {matchResult ? null : callText}
      </div>
      {viewerPlayer ? (
        <div className="text-xs text-muted-foreground">
          {t("You are playing as {name}", { name: viewerPlayer.displayName })}
        </div>
      ) : (
        <div className="text-xs text-muted-foreground">
          {t("Join this game on this device to take turns.")}
        </div>
      )}
    </div>
  );
}

type LatestResolutionProps = {
  latestBody: string;
  latestPlayerNames: string | undefined;
};

function LatestResolution({ latestBody, latestPlayerNames }: LatestResolutionProps) {
  const t = useExtracted("GameTable");

  return (
    <div className="space-y-0.5 border-bs border-border pbs-2.5 sm:border-s sm:border-bs-0 sm:ps-4 sm:pbs-0">
      <div className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        <AlertTriangleIcon className="size-3" aria-hidden />
        {t("Latest resolution")}
      </div>
      <div data-slot="game-latest-resolution" className="text-sm leading-snug text-foreground">
        {latestBody}
      </div>
      {latestPlayerNames ? (
        <div className="text-xs text-muted-foreground">{latestPlayerNames}</div>
      ) : null}
    </div>
  );
}

const grids = [
  "",
  "grid-cols-1",
  "grid-cols-1 sm:grid-cols-2",
  "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  "grid-cols-2 lg:grid-cols-4",
  "grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5",
];
function GameTableOpponentsSection({
  screen,
  snapshot,
  freezeLaneLayout,
  laneFor,
}: {
  screen: TableScreen;
  snapshot: MatchSnapshot;
  freezeLaneLayout: boolean;
  laneFor: (lane: TableScreen["opponents"][number]) => ReactNode;
}) {
  const t = useExtracted("GameTable");
  const { opponents } = screen;
  const gridClass = cn("grid gap-3", grids[screen.columns]);
  return (
    <section aria-label={t("Opponents")} className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          <UsersIcon className="size-3.5" aria-hidden />
          <span>{t("Opponents")}</span>
          <span className="text-muted-foreground/60">·</span>
          <span className="tabular-nums">{opponents.length}</span>
        </div>
      </div>
      {freezeLaneLayout ? (
        <div className={gridClass}>
          {opponents.map((player) => (
            <div key={snapshot.players[player.index].playerId}>{laneFor(player)}</div>
          ))}
        </div>
      ) : (
        <m.div variants={listStagger} initial="hidden" animate="show" className={gridClass}>
          {opponents.map((player) => (
            <m.div key={snapshot.players[player.index].playerId} variants={listItem}>
              {laneFor(player)}
            </m.div>
          ))}
        </m.div>
      )}
    </section>
  );
}

type RoundHistorySectionProps = {
  snapshot: MatchSnapshot;
};

function RoundHistorySection({ snapshot }: RoundHistorySectionProps) {
  const tHistory = useExtracted("RoundHistory");
  const [prevRoundStatus, setPrevRoundStatus] = useState(snapshot.roundStatus);
  const [expandedSections, setExpandedSections] = useState<string[]>(() =>
    snapshot.roundStatus === "completed" ? ["history", "breakdown"] : ["history"],
  );

  if (snapshot.roundStatus !== prevRoundStatus) {
    setPrevRoundStatus(snapshot.roundStatus);
    if (snapshot.roundStatus === "completed") {
      setExpandedSections((current) =>
        current.includes("breakdown") ? current : [...current, "breakdown"],
      );
    }
  }

  return (
    <Card className="w-full">
      <CardContent>
        <Accordion value={expandedSections} onValueChange={setExpandedSections}>
          <AccordionItem value="history">
            <AccordionTrigger size="lg">{tHistory("Score by round")}</AccordionTrigger>
            <AccordionContent>
              <RoundHistoryTable
                history={snapshot.roundHistory}
                players={snapshot.players}
                winnerPlayerId={snapshot.winnerPlayerId}
              />
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="breakdown">
            <AccordionTrigger size="lg">{tHistory("Current round breakdown")}</AccordionTrigger>
            <AccordionContent>
              <div className="px-5 pbs-2">
                <p className="text-sm text-muted-foreground">
                  {tHistory("Detailed scoring for the active or most recently completed round.")}
                </p>
              </div>
              <ScoreSummary players={snapshot.players} />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}
