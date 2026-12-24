/** Alternating pairs of runs, one backend at a time: `node compare.mjs [pairs] [thinkMs]`. */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import path from "node:path";

import { summarize } from "./report.mjs";
import { CONVEX_VERSION } from "./servers.mjs";
import { CLIENT_CPUS, ORIGINAL, RESULTS, ROOT, SERVER_CPUS, WORK } from "./settings.mjs";

const pairs = Number(process.argv[2] ?? 10);
const thinkMs = Number(process.argv[3] ?? 100);
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const packageVersion = (name) =>
  JSON.parse(readFileSync(path.join(ROOT, "node_modules", name, "package.json"), "utf8")).version;

mkdirSync(RESULTS, { recursive: true });
const file = path.join(RESULTS, `pairs-think-${thinkMs}.json`);
const all = {
  original: ORIGINAL,
  candidate: git("rev-parse", "--short", "HEAD"),
  convex: CONVEX_VERSION,
  miniflare: packageVersion("miniflare"),
  node: process.version,
  cpu: cpus()[0].model,
  serverCpus: SERVER_CPUS,
  clientCpus: CLIENT_CPUS,
  thinkMs,
  runs: [],
};
for (let pair = 0; pair < pairs; pair += 1) {
  // Both runs of a pair play the same two games. The order flips each pair, so drift favours neither.
  const seeds = [3 + pair * 2, 4 + pair * 2];
  const order = pair % 2 === 0 ? ["convex", "worker"] : ["worker", "convex"];
  for (const backend of order) {
    const output = path.join(WORK, "run.json");
    const args = [
      "-c",
      CLIENT_CPUS,
      process.execPath,
      path.join(import.meta.dirname, "run.mjs"),
      backend,
      output,
    ];
    args.push(JSON.stringify({ seeds, thinkMs, coldRestarts: 2 }));
    execFileSync("taskset", args, { stdio: "inherit", timeout: 300_000 });
    all.runs.push({ pair, ...JSON.parse(readFileSync(output, "utf8")) });
    writeFileSync(file, `${JSON.stringify(all)}\n`);
  }
  console.log(`After pair ${pair + 1} of ${pairs}\n${summarize(all)}\n`);
}
