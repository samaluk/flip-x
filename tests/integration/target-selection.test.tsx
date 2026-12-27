import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { interact } from "@/game/client/screen";
import { GameTableView } from "@/game/screens/game-table-view";
import { vrtSnapshotPendingFreeze } from "@/tests/fixtures/vrt-game-snapshots";
import { withIntlEn } from "@/tests/test-intl";

describe("target selection", () => {
  it("skips unchanged opponents but sends the updated version for legal targets", () => {
    const { players, pendingAction } = vrtSnapshotPendingFreeze;
    if (!pendingAction) throw new Error("Expected a pending freeze");
    const [viewer, sam, jordan] = players;
    let laneReads = 0;
    const idle = {
      ...jordan,
      // The table serializes players by array index. Only hand and lane calls use "player".
      toJSON(key: string) {
        if (key === "player") laneReads++;
        return jordan;
      },
    };
    const commands: ReturnType<typeof interact>[] = [];
    const table = (version: number) =>
      withIntlEn(
        <GameTableView
          snapshot={{
            ...vrtSnapshotPendingFreeze,
            version,
            players: [viewer, sam, idle],
            pendingAction: { ...pendingAction, eligibleTargetIds: [sam.playerId] },
          }}
          onHit={() => {}}
          onStay={() => {}}
          onResolveAction={(target) =>
            commands.push(interact({ kind: "target", version, target }, false))
          }
          onStartNextRound={() => {}}
          disableCardFlip3d
          freezeLaneLayout
        />,
      );

    const { rerender } = render(table(5));
    expect(laneReads).toBeGreaterThan(0);
    const mountedReads = laneReads;
    rerender(table(6));
    expect(laneReads).toBe(mountedReads);
    expect(screen.queryByRole("button", { name: "Select Jordan as target" })).toBeNull();
    act(() => screen.getByRole("button", { name: "Select Sam as target" }).click());
    expect(commands).toEqual([
      { type: "RESOLVE_ACTION", expectedVersion: 6, targetPlayerId: sam.playerId },
    ]);
  });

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
