/** One run: a fresh server, one warm-up game that isn't counted, then the counted games. */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { playGame } from "./measure.mjs";
import { BACKENDS } from "./players.mjs";
import { startConvex, startWorkerd } from "./servers.mjs";

const [, , backend, output, options] = process.argv;
const { seeds, thinkMs, coldRestarts } = JSON.parse(options);
const start = { convex: startConvex, worker: startWorkerd }[backend];
const games = JSON.parse(readFileSync(path.join(import.meta.dirname, "games.json"), "utf8"));
const bySeed = (seed) => games.find((game) => game.seed === seed);
const load = () => Number(readFileSync("/proc/loadavg", "utf8").split(" ")[0]);

/** CPU milliseconds that a process and its descendants have used. Linux counts 100 ticks a second. */
function cpuMs(root) {
  const processes = readdirSync("/proc")
    .filter((name) => /^\d+$/.test(name))
    .flatMap((pid) => {
      try {
        const fields = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ").at(-1).split(" ");
        return [
          {
            pid: Number(pid),
            parent: Number(fields[1]),
            ticks: Number(fields[11]) + Number(fields[12]),
          },
        ];
      } catch {
        return [];
      }
    });
  const total = (pid) =>
    processes
      .filter((p) => p.parent === pid)
      .reduce((sum, p) => sum + total(p.pid), processes.find((p) => p.pid === pid)?.ticks ?? 0);
  return total(root) * 10;
}

const result = {
  backend,
  startedAt: new Date().toISOString(),
  loadBefore: load(),
  warm: [],
  cold: [],
};
let server = await start();
try {
  const warmUp = await BACKENDS[backend].open(server.url, bySeed(1));
  await playGame(warmUp, bySeed(1), { thinkMs: 0 });
  await warmUp.close();

  const cpuBefore = cpuMs(server.pid);
  for (const seed of seeds) {
    const table = await BACKENDS[backend].open(server.url, bySeed(seed));
    for (const sample of await playGame(table, bySeed(seed), { thinkMs }))
      result.warm.push({ seed, ...sample });
    await table.close();
  }
  result.serverCpuMs = cpuMs(server.pid) - cpuBefore;

  // Cold: the server restarts on the stored match, the players reconnect, and one of them moves.
  const game = bySeed(2);
  const table = await BACKENDS[backend].open(server.url, game);
  const { match } = table;
  await table.close();
  for (let index = 0; index < coldRestarts; index += 1) {
    const { storage } = server;
    await server.stop({ keep: true });
    server = await start({ store: storage });
    const connecting = performance.now();
    const cold = await BACKENDS[backend].attach(server.url, match);
    const connected = Number((performance.now() - connecting).toFixed(3));
    const [first, second] = await playGame(
      cold,
      { commands: game.commands.slice(index * 2, index * 2 + 2) },
      { thinkMs, limit: 2 },
    );
    result.cold.push({ connected, first, second });
    await cold.close();
  }
} finally {
  await server.stop();
}
result.loadAfter = load();
writeFileSync(output, JSON.stringify(result));
process.exit(0);
