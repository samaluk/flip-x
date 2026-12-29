import * as Schema from "effect/Schema";
import { callEngine } from "@/game/logic/wasm-module";

import { RequestEnvelope } from "@/game/protocol/match-protocol";

const decodeCommand = Schema.decodeUnknownSync(
  Schema.Struct({ send: Schema.Struct({ request: Schema.NullOr(RequestEnvelope.request) }) }),
);

export type Interaction =
  | { kind: "start" | "next" | "hit" | "stay"; version: number }
  | { kind: "target"; version: number; target: string }
  | { kind: "setting"; version: number; target: string; value: string };

export function interact(input: Interaction, busy: boolean) {
  return decodeCommand(callEngine({ interact: { input, busy } })).send.request;
}
