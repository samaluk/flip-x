import { useState, useLayoutEffect, useRef, useId } from "react";
import * as Schema from "effect/Schema";
import { callEngine } from "@/game/logic/wasm-module";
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

const Hands = Schema.Array(
  Schema.Struct({
    player: Schema.String,
    cards: Schema.Array(Schema.Struct({ id: Schema.String, until: Schema.NullOr(Schema.Number) })),
  }),
);
const decodeObservation = Schema.decodeUnknownSync(
  Schema.Struct({
    observed: Schema.Struct({ hands: Hands, delay: Schema.NullOr(Schema.Number) }),
  }),
);

const idle: typeof Hands.Type = [];

function useDeals(players: MatchSnapshot["players"]) {
  const previous = useRef<typeof Hands.Type>([]);
  const [hands, setHands] = useState(idle);
  useLayoutEffect(() => {
    let timer: number | undefined;
    function observe() {
      const { observed } = decodeObservation(
        callEngine({
          observe: { players, hands: previous.current, now: Math.floor(performance.now()) },
        }),
      );
      previous.current = observed.hands;
      setHands(observed.delay === null ? idle : observed.hands);
      if (observed.delay !== null) timer = window.setTimeout(observe, observed.delay);
    }
    observe();
    return () => window.clearTimeout(timer);
  }, [players]);
  return hands;
}

export function useTableDisplay(snapshot: MatchSnapshot, frozen = false) {
  const scope = useId();
  const hands = useDeals(snapshot.players);
  const sections = useSections(snapshot.roundStatus);
  return {
    sections,
    id: snapshot.matchId.slice(0, 8),
    display: {
      scope,
      frozen,
      flat: frozen,
      hands,
    },
  };
}
