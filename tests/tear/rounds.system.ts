import { tableSystem } from "./table-system";

export default tableSystem({
  id: "rounds",
  description: "three players on a good network, so trials get further into a match",
  players: ["ada", "sam", "kim"],
  start: "with cards dealt",
  maxSteps: 70,
  hasFaults: false,
  cover: { "round-over": 0 },
});
