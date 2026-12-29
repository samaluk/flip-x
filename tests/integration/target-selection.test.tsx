import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { interact } from "@/game/client/screen";
import { GameTableView } from "@/game/screens/game-table-view";
import { vrtSnapshotPendingFreeze } from "@/tests/fixtures/vrt-game-snapshots";
import { withIntlEn } from "@/tests/test-intl";

describe("target selection", () => {
  it("preserves unchanged opponents but sends the updated version for legal targets", () => {
    const { players, pendingAction } = vrtSnapshotPendingFreeze;
    if (!pendingAction) throw new Error("Expected a pending freeze");
    const [viewer, sam, jordan] = players;
    const commands: ReturnType<typeof interact>[] = [];
    const table = (version: number) =>
      withIntlEn(
        <GameTableView
          snapshot={{
            ...vrtSnapshotPendingFreeze,
            version,
            players: [viewer, sam, jordan],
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
    const idle = screen.getByRole("heading", { name: "Jordan" });
    rerender(table(6));
    expect(screen.getByRole("heading", { name: "Jordan" })).toBe(idle);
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
