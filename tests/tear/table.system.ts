import { tableSystem } from "./table-system";

export default tableSystem({
  id: "table",
  description: "two players' clicks, renders, network faults, time, hibernation and restarts",
  players: ["ada", "sam"],
  start: "with cards dealt",
  maxSteps: 50,
  hasFaults: true,
  bug: "awaits-analytics-before-saving",
  // Only what 25 trials reach on any seed. The recorded traces cover the rare cases, such as both
  // players moving at once or a reply that gets lost.
  cover: {
    disconnected: 0,
    hibernated: 0,
    "player-went-offline": 0,
    "reply-forgotten": 0,
    settled: 50,
  },
});
