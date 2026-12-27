import * as Schema from "effect/Schema";
import { callEngine } from "@/game/logic/wasm-module";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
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
const Controls = Schema.Struct({
  buttons: Schema.Array(
    Schema.Struct({
      action: Schema.Literals(["hit", "stay", "next"]),
      label: Schema.Literals(["hit", "stay", "next", "draw", "drawing", "staying"]),
      disabled: Schema.Boolean,
    }),
  ),
  prompt: Schema.NullOr(Schema.Literals(["freeze", "flip", "freezing", "flipping"])),
  hint: Schema.NullOr(Schema.Literals(["choose", "join", "wait", "drawing", "staying"])),
  announce: Schema.Boolean,
  name: Schema.String,
  count: Schema.Number,
});
const Screen = Schema.Struct({
  page: Schema.Array(Schema.Literals(["header", "join", "settings", "table"])),
  header: Schema.Array(Schema.Literals(["code", "start"])),
  table: Schema.Array(
    Schema.Literals(["hud", "opponents", "hand", "history", "mobile", "desktop"]),
  ),
  viewer: Schema.NullOr(Lane),
  opponents: Schema.Array(Lane),
  active: Schema.NullOr(Schema.Number),
  winner: Schema.NullOr(Schema.Number),
  announcement: Schema.Literals(["over", "won", "winner", "scored", "deciding", "waiting"]),
  controls: Controls,
  columns: Schema.Literals([0, 1, 2, 3, 4, 5]),
  pending: Schema.Boolean,
  canEdit: Schema.Boolean,
  finished: Schema.Boolean,
  lobbyActions: Schema.Boolean,
  startDisabled: Schema.Boolean,
  invite: Schema.NullOr(Schema.String),
});
export type TableScreen = typeof Screen.Type;
const decodeRender = Schema.decodeUnknownSync(
  Schema.Struct({ rendered: Schema.Struct({ screen: Screen }) }),
);
const decodeCommand = Schema.decodeUnknownSync(
  Schema.Struct({ send: Schema.Struct({ request: Schema.NullOr(RequestEnvelope.request) }) }),
);

export function renderTable(snapshot: MatchSnapshot, busy = false) {
  return decodeRender(callEngine({ render: { snapshot, busy } })).rendered.screen;
}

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
