import * as Layer from "effect/Layer";

import { FunctionImpl, GroupImpl } from "./_generated/server";
import groupSpec from "./turns.spec";
import { playerIdFromConfectWire } from "./lib/convex-id-bridge";
import { runMatchMutation } from "./lib/match-mutation";
import * as turnFns from "./turns";

const takeTurn = FunctionImpl.make(groupSpec, "takeTurn", (args) =>
  runMatchMutation(args, turnFns.takeTurnForSession),
);
const resolveAction = FunctionImpl.make(groupSpec, "resolveAction", (args) =>
  runMatchMutation(args, (ctx, input) =>
    turnFns.resolveActionForSession(ctx, {
      ...input,
      targetPlayerId: playerIdFromConfectWire(input.targetPlayerId),
    }),
  ),
);

export default GroupImpl.make(groupSpec).pipe(
  Layer.provide(takeTurn),
  Layer.provide(resolveAction),
  GroupImpl.finalize,
);
