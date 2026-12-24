import { tableSystem } from "@/tests/tear/table-system";

import { MATCH_TRACES } from "./match-traces";

/** Tear allows one system per file, so `match-traces.test.ts` picks the trace to play. */
const trace = MATCH_TRACES[Number(process.env.MATCH_TRACE ?? 0)]!;

export default tableSystem({
  id: "trace",
  description: trace.name,
  players: trace.players,
  start: trace.cards ? "with cards dealt" : "in the lobby",
  maxSteps: trace.steps.length + 20,
  hasFaults: false,
  trace: { cards: trace.cards ?? [], steps: trace.steps, expected: trace.expected },
  ...(trace.catches ? { bug: trace.catches.bug } : {}),
});
