import * as Schema from "effect/Schema";

import { CardValue } from "../game/logic/card-types";

export const DeterministicStartOptions = Schema.Struct({
  roundSeed: Schema.Struct({
    drawPile: Schema.Array(CardValue),
  }),
});
