import * as Layer from "effect/Layer";

import { FunctionImpl, GroupImpl } from "./_generated/server";
import groupSpec from "./rounds.spec";
import { cloneDeterministicStart } from "./lib/deterministic_start";
import { runMatchMutation } from "./lib/match-mutation";
import * as roundFns from "./rounds";

const startNextRound = FunctionImpl.make(groupSpec, "startNextRound", (args) =>
  runMatchMutation(args, (ctx, input) =>
    roundFns.startNextRoundForSession(ctx, {
      ...input,
      deterministicStart: cloneDeterministicStart(input.deterministicStart),
    }),
  ),
);

export default GroupImpl.make(groupSpec).pipe(Layer.provide(startNextRound), GroupImpl.finalize);
