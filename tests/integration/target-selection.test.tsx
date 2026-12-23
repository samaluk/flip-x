import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { GameTableView } from "@/game/screens/game-table-view";
import { vrtSnapshotPendingFreeze } from "@/tests/fixtures/vrt-game-snapshots";
import { withIntlEn } from "@/tests/test-intl";

describe("target selection", () => {
  it("sends the current choice when two identical choices follow each other", () => {
    const chosen: string[] = [];
    const table = (choice: string) =>
      withIntlEn(
        <GameTableView
          snapshot={vrtSnapshotPendingFreeze}
          onHit={vi.fn()}
          onStay={vi.fn()}
          onResolveAction={() => chosen.push(choice)}
          onStartNextRound={vi.fn()}
          disableCardFlip3d
          freezeLaneLayout
        />,
      );
    const { rerender } = render(table("first"));
    rerender(table("second"));

    act(() => screen.getByRole("button", { name: "Select Sam as target" }).click());

    expect(chosen).toEqual(["second"]);
  });
});
