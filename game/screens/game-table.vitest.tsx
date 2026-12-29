import { render, screen } from "@testing-library/react";
import { act } from "react";
import { describe, expect, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import {
  vrtSnapshotFlip7Hand,
  vrtSnapshotMatchComplete,
  vrtSnapshotMidRound,
  vrtSnapshotPendingFreeze,
  vrtSnapshotRoundComplete,
} from "@/tests/fixtures/vrt-game-snapshots";
import { withIntlEn } from "@/tests/test-intl";

import { Table } from "@/tests/integration/table";
import "./game-table.vrt.css";

async function checkGameTable(snapshot: MatchSnapshot, name: string) {
  await act(async () => {
    render(
      withIntlEn(
        <div
          data-vrt-snapshot
          data-testid="vrt-game-table"
          className="inline-block min-w-7xl bg-background p-6 align-top text-foreground"
        >
          <Table {...snapshot} />
        </div>,
      ),
    );

    await Promise.resolve();
  });
  await page.viewport(1440, 2400);
  await expect(page.getByTestId("vrt-game-table")).toMatchScreenshot(name);
}

describe("GameTable VRT", () => {
  test("mid-round with opponents and bust lane", async () => {
    await checkGameTable(vrtSnapshotMidRound, "game-mid-round");
  });

  test("pending freeze target selection", async () => {
    await checkGameTable(vrtSnapshotPendingFreeze, "game-pending-freeze");
  });

  test("round complete with next round control including busted opponent", async () => {
    await checkGameTable(vrtSnapshotRoundComplete, "game-round-complete");
    expect(screen.getByRole("button", { name: /start next round/i })).toBeInTheDocument();
    expect(screen.getByText("Busted")).toBeInTheDocument();
  });

  test("finished match announces the winner", async () => {
    await checkGameTable(vrtSnapshotMatchComplete, "game-match-complete");
  });

  test("viewer flip 7 hand", async () => {
    await checkGameTable(vrtSnapshotFlip7Hand, "game-flip7-hand");
  });
});
