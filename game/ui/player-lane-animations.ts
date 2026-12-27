import { useEffect, useRef, useState } from "react";

import type { HandView } from "@/game/client/hand";

/** Only animate cards added after the first paint, including after a reconnect. */
export function usePlayerLaneAnimations(cards: HandView["cards"]) {
  const previous = useRef<Set<string> | null>(null);
  const [dealing, setDealing] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    const ids = new Set(cards.map(({ card }) => card.id));
    const before = previous.current;
    previous.current = ids;
    if (before) {
      const added = new Set([...ids].filter((id) => !before.has(id)));
      if (added.size) setDealing(added);
    }
  }, [cards]);
  useEffect(() => {
    if (!dealing.size) return undefined;
    const timeout = window.setTimeout(() => setDealing(new Set()), 750);
    return () => window.clearTimeout(timeout);
  }, [dealing]);
  return dealing;
}
