import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { GameTableView } from "@/game/screens/game-table-view";
import { stackedDeck } from "@/tests/builders/cards";
import { MatchTable } from "@/tests/builders/match-table";
import { Table } from "./table";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { withIntlEn } from "@/tests/test-intl";

function snapshot(): MatchSnapshot {
  return {
    matchId: "match-1",
    status: "in_progress",
    version: 1,
    targetScore: 200,
    settings: {
      targetScore: 200,
      maxNumberCardValue: 12,
      numberCardRange: { min: 0, max: 12 },
      modifierRange: { min: 2, max: 10, includesX2: true },
      modeLabel: "Classic Game",
    },
    currentRoundNumber: 1,
    dealerSeat: 0,
    viewerPlayerId: "p1",
    activePlayerId: "p1",
    pendingAction: null,
    pendingFlip3: null,
    roundStatus: "player_turns",
    endedBy: "unknown",
    latestEvent: null,
    roundHistory: [],
    players: [
      {
        playerId: "p1",
        displayName: "Alex",
        seatIndex: 0,
        totalScore: 12,
        isOnline: true,
        roundStatus: "active",
        pointsAtRisk: 12,
        numberCards: [],
        bustCard: null,
        modifierCards: [],
        heldActionCards: [],
        receivedActionCards: [],
        scoreBreakdown: {
          additiveModifierTotal: 0,
          finalRoundScore: 12,
          flip7Bonus: 0,
          multipliedTotal: 12,
          multiplierApplied: false,
          numberCardTotal: 12,
        },
      },
    ],
  };
}

function renderTurnControls(match: MatchSnapshot) {
  render(withIntlEn(<Table {...match} />));
  return within(screen.getAllByRole("region", { name: "Turn actions" })[0]);
}

describe("round flow UI", () => {
  it("shows hit and stay controls for the active player", () => {
    const controls = renderTurnControls(snapshot());

    expect(controls.getByRole("button", { name: /hit for alex/i })).toBeInTheDocument();
    expect(controls.getByRole("button", { name: /stay for alex/i })).toBeInTheDocument();
  });

  it("disables turn controls when this device does not own the active seat", () => {
    const controls = renderTurnControls({ ...snapshot(), viewerPlayerId: "p2" });

    expect(controls.getByRole("button", { name: /hit for alex/i })).toBeDisabled();
    expect(controls.getByRole("button", { name: /stay for alex/i })).toBeDisabled();
    expect(controls.getByText(/waiting for alex/i)).toBeInTheDocument();
  });

  it("keeps stay disabled while the active player is resolving Flip Three", () => {
    const controls = renderTurnControls({
      ...snapshot(),
      pendingFlip3: {
        sourcePlayerId: "p2",
        targetPlayerId: "p1",
        cardsRemaining: 2,
        deferredActionCards: [],
      },
    });

    expect(controls.getByRole("button", { name: /draw \(2\)/i })).toBeInTheDocument();
    expect(controls.getByRole("button", { name: /stay for alex/i })).toBeDisabled();
  });

  it("shows immediate feedback while a hit is optimistic", () => {
    const controls = renderTurnControls({
      ...snapshot(),
      optimisticTurn: { action: "hit", playerId: "p1" },
    });

    expect(controls.getByRole("button", { name: /drawing/i })).toBeDisabled();
    expect(controls.getByRole("button", { name: /stay for alex/i })).toBeDisabled();
  });
});

it("disables a draw when the room reports an exhausted deck and still allows staying", () => {
  const controls = renderTurnControls({
    ...snapshot(),
    permissions: {
      join: null,
      updateSettings: "InvalidMatchState",
      startMatch: "InvalidMatchState",
      startNextRound: "InvalidMatchState",
      hit: "DeckExhausted",
      stay: null,
      resolveAction: "InvalidAction",
      targets: [],
    },
  });
  expect(controls.getByRole("button", { name: /hit for alex/i })).toBeDisabled();
  expect(controls.getByRole("button", { name: /stay for alex/i })).toBeEnabled();
});

it("replaces both spectator invitations when the last color is taken during a turn", () => {
  const table = MatchTable.started(["Ada", "Sam"], stackedDeck([1, 2, 3, 4]));
  const view = () =>
    withIntlEn(
      <GameTableView
        snapshot={table.seenBy("Visitor")}
        onHit={() => {}}
        onStay={() => {}}
        onResolveAction={() => {}}
        onStartNextRound={() => {}}
      />,
    );
  const { rerender } = render(view());
  expect(screen.getByText(/Join this game on this device/)).toBeInTheDocument();
  expect(screen.getAllByText(/Join the game from this device/).length).toBeGreaterThan(0);

  for (let i = 2; i < 20; i++) {
    table.send(`Guest ${i}`, { type: "JOIN", playerName: `Guest ${i}` });
  }
  rerender(view());
  expect(screen.queryByText(/^Join (this|the) game/)).not.toBeInTheDocument();
  for (const controls of screen.getAllByRole("region", { name: "Turn actions" })) {
    expect(
      within(controls).getByText("All player colors are taken. This game is full."),
    ).toBeInTheDocument();
    expect(within(controls).getByRole("button", { name: /hit for/i })).toBeDisabled();
    expect(within(controls).getByRole("button", { name: /stay for/i })).toBeDisabled();
  }
});
