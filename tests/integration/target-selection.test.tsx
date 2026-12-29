import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { interact } from "@/game/client/screen";
import { Table } from "@/tests/integration/table";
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
        <Table
          {...{
            ...vrtSnapshotPendingFreeze,
            version,
            players: [viewer, sam, jordan],
            pendingAction: { ...pendingAction, eligibleTargetIds: [sam.playerId] },
          }}
          onTarget={(target) => commands.push(interact({ kind: "target", version, target }, false))}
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
      withIntlEn(<Table {...vrtSnapshotPendingFreeze} onTarget={() => chosen.push(choice)} />);
    const { rerender } = render(table("first"));
    rerender(table("second"));

    act(() => screen.getByRole("button", { name: "Select Sam as target" }).click());

    expect(chosen).toEqual(["second"]);
  });
});
