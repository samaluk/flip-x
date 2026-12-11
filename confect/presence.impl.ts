import * as Layer from "effect/Layer";

import { FunctionImpl, GroupImpl } from "./_generated/server";
import groupSpec from "./presence.spec";
import * as presenceFns from "./presence";

const heartbeat = FunctionImpl.make(groupSpec, "heartbeat", presenceFns.heartbeat);
const list = FunctionImpl.make(groupSpec, "list", presenceFns.list);
const disconnect = FunctionImpl.make(groupSpec, "disconnect", presenceFns.disconnect);
const syncPlayer = FunctionImpl.make(groupSpec, "syncPlayer", presenceFns.syncPlayer);
const listMatchPresence = FunctionImpl.make(
  groupSpec,
  "listMatchPresence",
  presenceFns.listMatchPresence,
);

export default GroupImpl.make(groupSpec).pipe(
  Layer.provide(heartbeat),
  Layer.provide(list),
  Layer.provide(disconnect),
  Layer.provide(syncPlayer),
  Layer.provide(listMatchPresence),
  GroupImpl.finalize,
);
