import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { GameTableView } from "@/game/screens/game-table-view";
import { vrtSnapshotMidRound } from "@/tests/fixtures/vrt-game-snapshots";

const noop = () => {};

export function Table({
  onTarget = noop,
  ...fields
}: Partial<MatchSnapshot> & { onTarget?: (id: string) => void }) {
  return (
    <GameTableView
      snapshot={{
        ...vrtSnapshotMidRound,
        viewerPlayerId: null,
        activePlayerId: null,
        latestEvent: null,
        roundHistory: [],
        ...fields,
      }}
      onHit={noop}
      onStay={noop}
      onStartNextRound={noop}
      onResolveAction={onTarget}
      freezeLaneLayout
      disableCardFlip3d
    />
  );
}
