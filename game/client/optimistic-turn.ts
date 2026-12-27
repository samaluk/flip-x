import * as Schema from "effect/Schema";
import type { MatchView } from "@/game/client/match-connection";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { callEngine } from "@/game/logic/wasm-module";

const decodePreview = Schema.decodeUnknownSync(
  Schema.Struct({
    preview: Schema.Struct({
      turn: Schema.NullOr(
        Schema.Struct({ playerId: Schema.String, action: Schema.Literals(["hit", "stay"]) }),
      ),
    }),
  }),
);

export function withOptimisticTurn({ snapshot, pending }: MatchView): MatchSnapshot | null {
  if (!snapshot) return null;
  const {
    preview: { turn },
  } = decodePreview(callEngine({ optimistic: { snapshot, pending } }));
  return turn ? { ...snapshot, optimisticTurn: turn } : snapshot;
}
