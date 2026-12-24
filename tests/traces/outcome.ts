import type { PlayerName } from "@/tests/tear/table-steps";
import type { PlayerView } from "@/tests/tear/player-page";

export type Outcome = {
  version: number;
  /** Each request a player's page sent, and how the match answered. */
  sent: Partial<Record<PlayerName, string[]>>;
  messages?: string[];
};

/** What a finished trace amounted to, the same on every runtime. */
export function outcomeOf(
  version: number,
  players: readonly PlayerName[],
  viewOf: (player: PlayerName) => PlayerView,
): Outcome {
  const views = players.map((player) => [player, viewOf(player)] as const);
  const messages = views.flatMap(([, view]) => view.messages);
  return {
    version,
    sent: Object.fromEntries(
      views.flatMap(([player, { sent }]) =>
        sent.length > 0 ? [[player, sent.map(({ type, outcome }) => `${type} ${outcome}`)]] : [],
      ),
    ),
    ...(messages.length > 0 ? { messages } : {}),
  };
}
