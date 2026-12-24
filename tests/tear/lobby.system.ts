import { tableSystem } from "./table-system";

export default tableSystem({
  id: "lobby",
  description: "the host edits settings and starts while the network misbehaves",
  players: ["ada", "sam"],
  start: "in the lobby",
  maxSteps: 40,
  hasFaults: true,
});
