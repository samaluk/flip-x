import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { GameTableView } from "@/game/screens/game-table-view";
import { vrtSnapshotMatchComplete, vrtSnapshotMidRound } from "@/tests/fixtures/vrt-game-snapshots";
import { withIntlEn } from "@/tests/test-intl";

function table(snapshot: MatchSnapshot) {
  return withIntlEn(
    <GameTableView
      snapshot={snapshot}
      onHit={vi.fn()}
      onStay={vi.fn()}
      onResolveAction={vi.fn()}
      onStartNextRound={vi.fn()}
      disableCardFlip3d
      freezeLaneLayout
    />,
  );
}

function renderTable(snapshot: MatchSnapshot) {
  return render(table(snapshot));
}

describe("finished match", () => {
  it("names the winner instead of inviting the next deal", () => {
    renderTable(vrtSnapshotMatchComplete);

    expect(screen.getByText("Sam wins the match with 215 points!")).toBeInTheDocument();
    expect(screen.getByText("Winner: Sam")).toBeInTheDocument();
    expect(screen.queryByText(/ready for the next deal/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Turn:/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /start next round/i })).not.toBeInTheDocument();
  });

  it("congratulates the viewer when they win", () => {
    renderTable({
      ...vrtSnapshotMatchComplete,
      viewerPlayerId: vrtSnapshotMatchComplete.winnerPlayerId!,
    });

    expect(screen.getByText("You win the match with 215 points!")).toBeInTheDocument();
  });

  it("announces the result to a waiting player when the live match ends", () => {
    const { container, rerender } = renderTable(vrtSnapshotMidRound);
    const liveRegion = container.querySelector('[data-slot="match-result"]');
    expect(liveRegion).toHaveAttribute("aria-live", "polite");
    expect(liveRegion).toBeEmptyDOMElement();

    rerender(table(vrtSnapshotMatchComplete));

    expect(container.querySelector('[data-slot="match-result"]')).toBe(liveRegion);
    expect(liveRegion).toHaveTextContent("Sam wins the match with 215 points!");
  });
});
