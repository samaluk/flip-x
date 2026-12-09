import * as Layer from "effect/Layer";

import { FunctionImpl, GroupImpl } from "./_generated/server";
import groupSpec from "./migrations.spec";
import * as migrationFns from "./migrations";

const run = FunctionImpl.make(groupSpec, "run", migrationFns.run);

export default GroupImpl.make(groupSpec).pipe(Layer.provide(run), GroupImpl.finalize);
