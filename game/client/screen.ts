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
const Controls = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("none") }),
  Schema.Struct({ kind: Schema.Literal("completed_round"), hasViewer: Schema.Boolean }),
  Schema.Struct({ kind: Schema.Literal("pending_resolve"), actionKind: Action }),
  Schema.Struct({ kind: Schema.Literal("pending_wait"), actionKind: Action }),
  Schema.Struct({
    kind: Schema.Literal("active_turn"),
    hasViewer: Schema.Boolean,
    viewerControlsTurn: Schema.Boolean,
    isInFlip3: Schema.Boolean,
    flip3CardsRemaining: Schema.Number,
    activeDisplayName: Schema.String,
    optimisticAction: Schema.NullOr(Schema.Literals(["hit", "stay"])),
    disableHit: Schema.Boolean,
    disableStay: Schema.Boolean,
  }),
]);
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
  startDisabled: Schema.Boolean,
  invite: Schema.NullOr(Schema.String),
});
export type TableScreen = typeof Screen.Type;
export type TurnControlsPhase = typeof Controls.Type;
const decodeRender = Schema.decodeUnknownSync(
  Schema.Struct({ rendered: Schema.Struct({ screen: Screen }) }),
);
const decodeCommand = Schema.decodeUnknownSync(
  Schema.Struct({ send: Schema.Struct({ request: RequestEnvelope.request }) }),
);

export function renderTable(snapshot: MatchSnapshot, busy = false) {
  return decodeRender(callEngine({ render: { snapshot, busy } })).rendered.screen;
}

export type Interaction =
  | { kind: "start" | "next" | "hit" | "stay"; version: number }
  | { kind: "target"; version: number; target: string }
  | {
      kind: "settings";
      version: number;
      patch: { targetScore?: number; maxNumberCardValue?: number };
    }
  | { kind: "join"; name: string; color: string };

export function interact(input: Interaction) {
  return decodeCommand(callEngine({ interact: { input } })).send.request;
}
