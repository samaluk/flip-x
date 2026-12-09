import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";

import { FunctionImpl, GroupImpl } from "./_generated/server";
import groupSpec from "./settings.spec";

const getRuntimeConfig = FunctionImpl.make(groupSpec, "getRuntimeConfig", () =>
  Config.schema(Schema.Int, "MATCH_TARGET_SCORE").pipe(
    Config.withDefault(200),
    Effect.map((matchTargetScore) => ({ matchTargetScore })),
    Effect.orDie,
  ),
);

export default GroupImpl.make(groupSpec).pipe(Layer.provide(getRuntimeConfig), GroupImpl.finalize);
