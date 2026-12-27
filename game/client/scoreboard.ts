import * as Schema from "effect/Schema";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { callEngine } from "@/game/logic/wasm-module";

const decodeSections = Schema.decodeUnknownSync(
  Schema.Struct({
    sections: Schema.Struct({ opened: Schema.Array(Schema.Literals(["history", "breakdown"])) }),
  }),
);

export function openedSections(
  current: MatchSnapshot["roundStatus"],
  previous?: MatchSnapshot["roundStatus"],
  opened?: readonly string[],
): string[] {
  return [
    ...decodeSections(callEngine({ sections: { current, previous, opened } })).sections.opened,
  ];
}
