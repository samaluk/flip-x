import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { View } from "@/game/ui/view";
import { useTableDisplay } from "@/game/hooks/use-table-display";
import { vrtSnapshotMidRound } from "@/tests/fixtures/vrt-game-snapshots";

const noop = () => {};

export function Table({
  onTarget = noop,
  ...fields
}: Partial<MatchSnapshot> & { onTarget?: (id: string) => void }) {
  const snapshot = {
    ...vrtSnapshotMidRound,
    viewerPlayerId: null,
    activePlayerId: null,
    latestEvent: null,
    roundHistory: [],
    ...fields,
  };
  const { sections, id, display } = useTableDisplay(snapshot, true);
  return (
    <View
      request={{ table: { snapshot, id, display, busy: false } }}
      bindings={{ selection: { sections }, click: { target: onTarget } }}
    />
  );
}
