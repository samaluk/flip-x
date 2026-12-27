import * as Schema from "effect/Schema";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { callEngine } from "@/game/logic/wasm-module";

const Cell = Schema.Struct({
  column: Schema.Number,
  score: Schema.Number,
  status: Schema.Literals(["winner", "reached", "remaining"]),
});
const Row = Schema.Struct({ player: Schema.Number, cells: Schema.Array(Cell) });
const decodeScores = Schema.decodeUnknownSync(
  Schema.Struct({ scoreboard: Schema.Struct({ rows: Schema.Array(Row) }) }),
);
const decodeSections = Schema.decodeUnknownSync(
  Schema.Struct({
    sections: Schema.Struct({ opened: Schema.Array(Schema.Literals(["history", "breakdown"])) }),
  }),
);

export function scoreboard(
  players: MatchSnapshot["players"],
  rounds: MatchSnapshot["roundHistory"],
  winner?: MatchSnapshot["winnerPlayerId"],
) {
  return decodeScores(callEngine({ scoreboard: { players, rounds, winner } })).scoreboard.rows;
}

export function openedSections(
  current: MatchSnapshot["roundStatus"],
  previous?: MatchSnapshot["roundStatus"],
  opened?: readonly string[],
): string[] {
  return [
    ...decodeSections(callEngine({ sections: { current, previous, opened } })).sections.opened,
  ];
}
