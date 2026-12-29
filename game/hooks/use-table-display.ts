import { useState, useEffect, useId } from "react";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { openedSections } from "@/game/client/scoreboard";

function useSections(roundStatus: MatchSnapshot["roundStatus"]) {
  const [state, setState] = useState(() => ({
    roundStatus,
    expanded: openedSections(roundStatus),
  }));
  if (state.roundStatus !== roundStatus) {
    setState({
      roundStatus,
      expanded: openedSections(roundStatus, state.roundStatus, state.expanded),
    });
  }

  return {
    value: state.expanded,
    onValueChange: (expanded: string[]) => setState({ roundStatus, expanded }),
  };
}

export function useTableDisplay(snapshot: MatchSnapshot, frozen = false) {
  const scope = useId();
  const [previous, setPrevious] = useState(snapshot.players);
  useEffect(() => {
    if (previous === snapshot.players) return undefined;
    const timeout = window.setTimeout(() => setPrevious(snapshot.players), 750);
    return () => window.clearTimeout(timeout);
  }, [previous, snapshot.players]);
  const sections = useSections(snapshot.roundStatus);
  return {
    sections,
    id: snapshot.matchId.slice(0, 8),
    display: {
      scope,
      frozen,
      flat: frozen,
      previous: previous === snapshot.players ? [] : previous,
    },
  };
}
