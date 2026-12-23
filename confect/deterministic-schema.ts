import * as Schema from "effect/Schema";

import { PlayableCard } from "../game/logic/card-types";

export const DeterministicStartOptions = Schema.Struct({
  roundSeed: Schema.Struct({
    drawPile: Schema.Array(PlayableCard).check(
      Schema.isMinLength(1),
      Schema.makeFilter(
        (cards) =>
          new Set(cards.map((card) => card.id)).size === cards.length ||
          "Card ids must be unique within a stacked deck",
      ),
    ),
  }),
});
