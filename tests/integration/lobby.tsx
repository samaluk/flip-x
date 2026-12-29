import { GamePageContent } from "@/game/screens/game-page-content";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";

const noop = () => {};
export function Lobby({ snapshot }: { snapshot: MatchSnapshot }) {
  return (
    <GamePageContent
      snapshot={snapshot}
      playerName=""
      selectedColorId={null}
      usedColorIds={[]}
      isJoining={false}
      joinFormAction={noop}
      onColorChange={noop}
      onPlayerNameChange={noop}
    />
  );
}
