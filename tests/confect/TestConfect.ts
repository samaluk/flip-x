import { Ref } from "@confect/core";
import type { DatabaseSchema, DataModel, Handler } from "@confect/server";
import { RegisteredConvexFunction } from "@confect/server";
import type { TestConvexForDataModel, TestConvexForDataModelAndIdentity } from "convex-test";
import { convexTest } from "convex-test";
import type { GenericMutationCtx, UserIdentity } from "convex/server";
import type { Value } from "convex/values";
import { Context, Effect, Layer, Schema } from "effect";

import convexSchema from "../../confect/_generated/convexSchema";
import type confectSchema from "../../confect/_generated/schema";
import tableNames from "../../confect/_generated/tableNames";
import migrationsComponentSchema from "../../node_modules/@convex-dev/migrations/dist/component/schema.js";
import presenceComponentSchema from "../../node_modules/@convex-dev/presence/dist/component/schema.js";
import rateLimiterComponentSchema from "../../node_modules/@convex-dev/rate-limiter/dist/component/schema.js";
import cascadingDeletesComponentSchema from "../../node_modules/@sholajegede/convex-cascading-deletes/dist/component/schema.js";

type ModuleGlob = Record<string, () => Promise<any>>;

interface ImportMetaWithGlob extends ImportMeta {
  glob: (pattern: string) => ModuleGlob;
}

export type TestConfectWithoutIdentity<ConfectSchema extends DatabaseSchema.AnyWithProps> = {
  query: <QueryRef extends Ref.AnyQuery>(
    queryRef: QueryRef,
    args: Ref.Args<QueryRef>,
  ) => Effect.Effect<Ref.Returns<QueryRef>, Ref.Error<QueryRef> | Schema.SchemaError>;
  mutation: <MutationRef extends Ref.AnyMutation>(
    mutationRef: MutationRef,
    args: Ref.Args<MutationRef>,
  ) => Effect.Effect<Ref.Returns<MutationRef>, Ref.Error<MutationRef> | Schema.SchemaError>;
  action: <ActionRef extends Ref.AnyAction>(
    actionRef: ActionRef,
    args: Ref.Args<ActionRef>,
  ) => Effect.Effect<Ref.Returns<ActionRef>, Ref.Error<ActionRef> | Schema.SchemaError>;
  run: {
    <E>(
      handler: Effect.Effect<void, E, Handler.MutationServices<ConfectSchema>>,
    ): Effect.Effect<void>;
    <A, B extends Value, E>(
      handler: Effect.Effect<A, E, Handler.MutationServices<ConfectSchema>>,
      returns: Schema.Codec<A, B>,
    ): Effect.Effect<A, Schema.SchemaError>;
  };
  fetch: (pathQueryFragment: string, init?: RequestInit) => Effect.Effect<Response>;
  finishInProgressScheduledFunctions: () => Effect.Effect<void>;
  finishAllScheduledFunctions: (advanceTimers: () => void) => Effect.Effect<void>;
};

export type TestConfectService<ConfectSchema extends DatabaseSchema.AnyWithProps> = {
  withIdentity: (userIdentity: Partial<UserIdentity>) => TestConfectWithoutIdentity<ConfectSchema>;
} & TestConfectWithoutIdentity<ConfectSchema>;

export const TestConfect = Context.Service<TestConfectService<typeof confectSchema>>(
  "@/tests/confect/TestConfect",
);

class TestConfectImplWithoutIdentity<
  ConfectSchema extends DatabaseSchema.AnyWithProps,
> implements TestConfectWithoutIdentity<ConfectSchema> {
  constructor(
    private tableNames: readonly DatabaseSchema.TableNames<ConfectSchema>[],
    private testConvex: TestConvexForDataModel<
      DataModel.ToConvexDataModel<DataModel.FromDatabaseSchema<ConfectSchema>>
    >,
  ) {}

  readonly query = <QueryRef extends Ref.AnyQuery>(queryRef: QueryRef, args: Ref.Args<QueryRef>) =>
    Ref.runWithCodec(queryRef, args, (functionReference, encodedArgs) =>
      (this.testConvex.query as any)(functionReference, encodedArgs),
    );

  readonly mutation = <MutationRef extends Ref.AnyMutation>(
    mutationRef: MutationRef,
    args: Ref.Args<MutationRef>,
  ) =>
    Ref.runWithCodec(mutationRef, args, (functionReference, encodedArgs) =>
      (this.testConvex.mutation as any)(functionReference, encodedArgs),
    );

  readonly action = <ActionRef extends Ref.AnyAction>(
    actionRef: ActionRef,
    args: Ref.Args<ActionRef>,
  ) =>
    Ref.runWithCodec(actionRef, args, (functionReference, encodedArgs) =>
      (this.testConvex.action as any)(functionReference, encodedArgs),
    );

  readonly run: TestConfectWithoutIdentity<ConfectSchema>["run"] = (<A, B extends Value, E>(
    handler: Effect.Effect<A, E, Handler.MutationServices<ConfectSchema>>,
    returns?: Schema.Codec<A, B>,
  ) => {
    const makeMutationLayer = (
      mutationCtx: GenericMutationCtx<
        DataModel.ToConvexDataModel<DataModel.FromDatabaseSchema<ConfectSchema>>
      >,
    ): Layer.Layer<Handler.MutationServices<ConfectSchema>> =>
      RegisteredConvexFunction.mutationLayer<ConfectSchema>(this.tableNames, mutationCtx);

    return returns === undefined
      ? Effect.promise(() =>
          this.testConvex.run((mutationCtx) =>
            Effect.runPromise(
              handler.pipe(Effect.asVoid, Effect.provide(makeMutationLayer(mutationCtx))),
            ),
          ),
        )
      : Effect.promise(() =>
          this.testConvex.run((mutationCtx) =>
            Effect.runPromise(
              handler.pipe(
                Effect.andThen(Schema.encodeEffect(returns)),
                Effect.provide(makeMutationLayer(mutationCtx)),
              ),
            ),
          ),
        ).pipe(Effect.andThen(Schema.decodeEffect(returns)));
  }) as TestConfectWithoutIdentity<ConfectSchema>["run"];

  readonly fetch = (pathQueryFragment: string, init?: RequestInit) =>
    Effect.promise(() => this.testConvex.fetch(pathQueryFragment, init));

  readonly finishInProgressScheduledFunctions = () =>
    Effect.promise(() => this.testConvex.finishInProgressScheduledFunctions());

  readonly finishAllScheduledFunctions = (advanceTimers: () => void) =>
    Effect.promise(() => this.testConvex.finishAllScheduledFunctions(advanceTimers));
}

class TestConfectImpl<
  ConfectSchema extends DatabaseSchema.AnyWithProps,
> implements TestConfectService<ConfectSchema> {
  private readonly testConfectImplWithoutIdentity: TestConfectImplWithoutIdentity<ConfectSchema>;

  constructor(
    private tableNames: readonly DatabaseSchema.TableNames<ConfectSchema>[],
    private testConvex: TestConvexForDataModelAndIdentity<
      DataModel.ToConvexDataModel<DataModel.FromDatabaseSchema<ConfectSchema>>
    >,
  ) {
    this.testConfectImplWithoutIdentity = new TestConfectImplWithoutIdentity<ConfectSchema>(
      tableNames,
      testConvex,
    );
  }

  readonly withIdentity = (userIdentity: Partial<UserIdentity>) =>
    new TestConfectImplWithoutIdentity<ConfectSchema>(
      this.tableNames,
      this.testConvex.withIdentity(userIdentity),
    );

  readonly query = <QueryRef extends Ref.AnyQuery>(queryRef: QueryRef, args: Ref.Args<QueryRef>) =>
    this.testConfectImplWithoutIdentity.query(queryRef, args);

  readonly mutation = <MutationRef extends Ref.AnyMutation>(
    mutationRef: MutationRef,
    args: Ref.Args<MutationRef>,
  ) => this.testConfectImplWithoutIdentity.mutation(mutationRef, args);

  readonly action = <ActionRef extends Ref.AnyAction>(
    actionRef: ActionRef,
    args: Ref.Args<ActionRef>,
  ) => this.testConfectImplWithoutIdentity.action(actionRef, args);

  readonly run: TestConfectService<ConfectSchema>["run"] = ((handler: any, returns?: any) =>
    this.testConfectImplWithoutIdentity.run(
      handler,
      returns,
    )) as TestConfectService<ConfectSchema>["run"];

  readonly fetch = (pathQueryFragment: string, init?: RequestInit) =>
    this.testConfectImplWithoutIdentity.fetch(pathQueryFragment, init);

  readonly finishInProgressScheduledFunctions = () =>
    this.testConfectImplWithoutIdentity.finishInProgressScheduledFunctions();

  readonly finishAllScheduledFunctions = (advanceTimers: () => void) =>
    this.testConfectImplWithoutIdentity.finishAllScheduledFunctions(advanceTimers);
}

const appModules = (import.meta as ImportMetaWithGlob).glob(
  "../../convex/**/*.{ts,tsx,js,mjs,cjs}",
);
const migrationsModules = (import.meta as ImportMetaWithGlob).glob(
  "../../node_modules/@convex-dev/migrations/dist/component/**/*.{js,mjs,cjs}",
);
const presenceModules = (import.meta as ImportMetaWithGlob).glob(
  "../../node_modules/@convex-dev/presence/dist/component/**/*.{js,mjs,cjs}",
);
const rateLimiterModules = (import.meta as ImportMetaWithGlob).glob(
  "../../node_modules/@convex-dev/rate-limiter/dist/component/**/*.{js,mjs,cjs}",
);
const cascadingDeletesModules = (import.meta as ImportMetaWithGlob).glob(
  "../../node_modules/@sholajegede/convex-cascading-deletes/dist/component/**/*.{js,mjs,cjs}",
);

function registerAppComponents(
  testConvex: TestConvexForDataModelAndIdentity<
    DataModel.ToConvexDataModel<DataModel.FromDatabaseSchema<typeof confectSchema>>
  >,
) {
  testConvex.registerComponent("migrations", migrationsComponentSchema, migrationsModules);
  testConvex.registerComponent("presence", presenceComponentSchema, presenceModules);
  testConvex.registerComponent("rateLimiter", rateLimiterComponentSchema, rateLimiterModules);
  testConvex.registerComponent(
    "convexCascadingDeletes",
    cascadingDeletesComponentSchema,
    cascadingDeletesModules,
  );
}

export const layer = () =>
  Layer.sync(TestConfect, () => {
    const testConvex = convexTest(convexSchema, appModules) as TestConvexForDataModelAndIdentity<
      DataModel.ToConvexDataModel<DataModel.FromDatabaseSchema<typeof confectSchema>>
    >;

    registerAppComponents(testConvex);

    return new TestConfectImpl<typeof confectSchema>(tableNames, testConvex);
  });
