import * as Effect from "effect/Effect";

import type { Id } from "../../convex/_generated/dataModel";
import { retainAppErrors } from "../../shared/lib/errors/domain";
import { MutationCtx } from "../_generated/services";
import { matchIdFromConfectWire } from "./convex-id-bridge";

export function runMatchMutation<Args extends { readonly matchId: string }, A, E, R>(
  args: Args,
  run: (
    ctx: MutationCtx,
    args: Omit<Args, "matchId"> & { matchId: Id<"matches"> },
  ) => Effect.Effect<A, E, R>,
) {
  return Effect.flatMap(MutationCtx, (ctx) =>
    run(ctx, { ...args, matchId: matchIdFromConfectWire(args.matchId) }),
  ).pipe(retainAppErrors);
}
