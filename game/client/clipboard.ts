import * as Schema from "effect/Schema";
import { callEngine } from "@/game/logic/wasm-module";

const Clipboard = Schema.Struct({
  attempt: Schema.Number,
  target: Schema.Literals(["", "code", "invite"]),
  phase: Schema.Literals(["idle", "writing", "manual", "copied"]),
  value: Schema.String,
});
const decode = Schema.decodeUnknownSync(
  Schema.Struct({
    copy: Schema.Struct({
      plan: Schema.Struct({
        state: Clipboard,
        clear: Schema.Boolean,
        write: Schema.NullOr(Schema.String),
        success: Schema.NullOr(Schema.Literals(["LobbyCodeDisplay.success", "Game.invited"])),
        expire: Schema.NullOr(Schema.Number),
      }),
    }),
  }),
);

export function planCopy(
  state: typeof Clipboard.Type | null,
  event:
    | { kind: "code" | "invite"; data: string; origin?: string; href?: string }
    | { kind: "success" | "failure" | "expire"; attempt: number }
    | { kind: "reset" },
) {
  return decode(callEngine({ copy: { state, event } })).copy.plan;
}
