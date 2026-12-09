import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { retainAppErrors } from "../shared/lib/errors/domain";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import groupSpec from "./rounds.spec";
import { MutationCtx } from "./_generated/services";
import { matchIdFromConfectWire } from "./lib/convex-id-bridge";
import { cloneDeterministicStart } from "./lib/deterministic_start";
import * as roundFns from "./rounds";

const startNextRound = FunctionImpl.make(groupSpec, "startNextRound", (args) =>
  Effect.gen(function* () {
    const ctx = yield* MutationCtx;
    return yield* roundFns.startNextRoundForSession(ctx, {
      ...args,
      matchId: matchIdFromConfectWire(args.matchId),
      deterministicStart: cloneDeterministicStart(args.deterministicStart),
    });
  }).pipe(retainAppErrors),
);

export default GroupImpl.make(groupSpec).pipe(Layer.provide(startNextRound), GroupImpl.finalize);
