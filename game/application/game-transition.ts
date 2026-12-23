import type { Id } from "../../convex/_generated/dataModel";
import type { EngineOutcome } from "../engine/engine";
import type { GameCommand } from "./game-command";

export type GameTransition = EngineOutcome & {
  command: GameCommand["type"];
  roundWrite: { kind: "create"; startedAt: number } | { kind: "update"; roundId: Id<"rounds"> };
};
