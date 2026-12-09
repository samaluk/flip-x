import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../matches.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../matches.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["createMatch"]: RegisteredConvexFunction.register({ ...definitions["createMatch"], handler: forward(definitions["createMatch"].handler) }),
["getMatchSnapshot"]: definitions["getMatchSnapshot"].handler,
["getMatchByCode"]: RegisteredConvexFunction.register({ ...definitions["getMatchByCode"], handler: forward(definitions["getMatchByCode"].handler) }),
["joinByCode"]: RegisteredConvexFunction.register({ ...definitions["joinByCode"], handler: forward(definitions["joinByCode"].handler) }),
["joinMatch"]: RegisteredConvexFunction.register({ ...definitions["joinMatch"], handler: forward(definitions["joinMatch"].handler) }),
["startMatch"]: RegisteredConvexFunction.register({ ...definitions["startMatch"], handler: forward(definitions["startMatch"].handler) }),
["updateMatchSettings"]: RegisteredConvexFunction.register({ ...definitions["updateMatchSettings"], handler: forward(definitions["updateMatchSettings"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../matches.spec")["default"]>;
