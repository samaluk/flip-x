import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { makePostHogConvexAnalyticsLayer } from "../shared/analytics/posthog-convex";
import { retainAppErrors } from "../shared/lib/errors/domain";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import groupSpec from "./matches.spec";
import { MutationCtx, QueryCtx } from "./_generated/services";
import { cloneDeterministicStart } from "./lib/deterministic_start";
import { runMatchMutation } from "./lib/match-mutation";
import { getMatchByCode, joinByCodeForSession } from "./match-lobby";
import { createMatchForSession, joinMatchForSession } from "./match-setup-players";
import { updateMatchSettingsForSession } from "./match-settings";
import { getMatchSnapshot, startMatchForSession } from "./matches";

const createMatch = FunctionImpl.make(groupSpec, "createMatch", (args) =>
  Effect.gen(function* () {
    const ctx = yield* MutationCtx;
    return yield* createMatchForSession(ctx, args).pipe(
      Effect.provide(makePostHogConvexAnalyticsLayer(ctx)),
    );
  }).pipe(retainAppErrors),
);
const getMatchSnapshotImpl = FunctionImpl.make(groupSpec, "getMatchSnapshot", getMatchSnapshot);
const getMatchByCodeImpl = FunctionImpl.make(groupSpec, "getMatchByCode", (args) =>
  Effect.gen(function* () {
    const ctx = yield* QueryCtx;
    return yield* getMatchByCode(ctx, args.lobbyCode);
  }).pipe(retainAppErrors),
);
const joinByCode = FunctionImpl.make(groupSpec, "joinByCode", (args) =>
  Effect.gen(function* () {
    const ctx = yield* MutationCtx;
    return yield* joinByCodeForSession(ctx, args);
  }).pipe(retainAppErrors),
);
const joinMatch = FunctionImpl.make(groupSpec, "joinMatch", (args) =>
  runMatchMutation(args, (ctx, input) =>
    joinMatchForSession(ctx, input).pipe(Effect.provide(makePostHogConvexAnalyticsLayer(ctx))),
  ),
);
const startMatch = FunctionImpl.make(groupSpec, "startMatch", (args) =>
  runMatchMutation(args, (ctx, input) =>
    startMatchForSession(ctx, {
      ...input,
      deterministicStart: cloneDeterministicStart(input.deterministicStart),
    }),
  ),
);
const updateMatchSettings = FunctionImpl.make(groupSpec, "updateMatchSettings", (args) =>
  runMatchMutation(args, updateMatchSettingsForSession),
);

export default GroupImpl.make(groupSpec).pipe(
  Layer.provide(createMatch),
  Layer.provide(getMatchSnapshotImpl),
  Layer.provide(getMatchByCodeImpl),
  Layer.provide(joinByCode),
  Layer.provide(joinMatch),
  Layer.provide(startMatch),
  Layer.provide(updateMatchSettings),
  GroupImpl.finalize,
);
