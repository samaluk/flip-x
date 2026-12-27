import * as Schema from "effect/Schema";

import { CardValue } from "@/game/logic/card-types";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { callEngine } from "@/game/logic/wasm-module";

const Hand = Schema.Struct({
  cards: Schema.Array(
    Schema.Struct({
      card: CardValue,
      active: Schema.Boolean,
      variant: Schema.optionalKey(Schema.Literal("received")),
    }),
  ),
  badges: Schema.Array(
    Schema.Literals([
      "busted",
      "banked",
      "frozen",
      "scored",
      "waiting",
      "dealer",
      "you",
      "online",
      "self",
      "incoming",
      "draw",
    ]),
  ),
  pose: Schema.NullOr(Schema.Literals(["bust", "stay"])),
});
export type HandView = typeof Hand.Type;
const decodeHand = Schema.decodeUnknownSync(Schema.Struct({ hand: Schema.Struct({ view: Hand }) }));

export function renderHand(input: {
  player: MatchSnapshot["players"][number];
  isDealer?: boolean;
  isViewer?: boolean;
  isSelfTargeting?: boolean;
  isActionSource?: boolean;
  incomingActionKind?: "freeze" | "flip_three" | null;
  flip3Remaining?: number | null;
}) {
  return decodeHand(callEngine({ hand: { input } })).hand.view;
}
