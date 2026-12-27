import * as Schema from "effect/Schema";
import { callEngine } from "@/game/logic/wasm-module";

import { RequestEnvelope } from "@/game/protocol/match-protocol";

const Action = Schema.Literals(["freeze", "flip_three"]);
const Lane = Schema.Struct({
  index: Schema.Number,
  isActive: Schema.Boolean,
  isViewer: Schema.Boolean,
  isDealer: Schema.Boolean,
  isActionSource: Schema.Boolean,
  isTargetable: Schema.Boolean,
  isSelfTargeting: Schema.Boolean,
  incomingActionKind: Schema.NullOr(Action),
  flip3Remaining: Schema.NullOr(Schema.Number),
  compact: Schema.Boolean,
});
export const decodeLane = Schema.decodeUnknownSync(Schema.fromJsonString(Lane));
const decodeCommand = Schema.decodeUnknownSync(
  Schema.Struct({ send: Schema.Struct({ request: Schema.NullOr(RequestEnvelope.request) }) }),
);

export type Interaction =
  | { kind: "start" | "next" | "hit" | "stay"; version: number }
  | { kind: "target" | "preset"; version: number; target: string }
  | {
      kind: "settings";
      version: number;
      patch: { targetScore?: number; maxNumberCardValue?: number };
    }
  | { kind: "join"; name: string; color: string };

export function interact(input: Interaction, busy: boolean) {
  return decodeCommand(callEngine({ interact: { input, busy } })).send.request;
}

export function joinRequest(name: string, color: string) {
  const request = interact({ kind: "join", name, color }, false);
  if (!request) throw new Error("Missing join request");
  return request;
}
