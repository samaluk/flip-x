/**
 * Where the time goes. Not part of the comparison: single runs that each change one thing.
 * 1. Both backends on disk and in memory, with and without pauses between commands.
 * 2. A minimal Convex app that saves one small document, alone and while also loading the game engine.
 */
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { playGame } from "./measure.mjs";
import { BACKENDS } from "./players.mjs";
import { quantile } from "./report.mjs";
import { startConvex, startWorkerd } from "./servers.mjs";
import { OLD, RESULTS, WORK } from "./settings.mjs";

const games = JSON.parse(readFileSync(path.join(import.meta.dirname, "games.json"), "utf8"));
const rows = [];
function note(what, values) {
  const row = {
    what,
    n: values.length,
    p50: quantile(values, 0.5),
    p95: quantile(values, 0.95),
    max: Math.max(...values),
  };
  rows.push(row);
  console.log(
    what.padEnd(66),
    `n ${row.n}  p50 ${row.p50.toFixed(1)}  p95 ${row.p95.toFixed(1)}  max ${row.max.toFixed(1)}`,
  );
}

for (const [where, place] of [
  [undefined, "disk"],
  ["/dev/shm", "memory"],
]) {
  for (const [backend, start] of [
    ["convex", startConvex],
    ["worker", startWorkerd],
  ]) {
    const server = await start({ where });
    try {
      const play = async (seed, thinkMs) => {
        const game = games.find((candidate) => candidate.seed === seed);
        const table = await BACKENDS[backend].open(server.url, game);
        const samples = await playGame(table, game, { thinkMs });
        await table.close();
        return samples.map((sample) => sample.opponentTable);
      };
      await play(1, 0);
      for (const thinkMs of [0, 100]) {
        note(`${backend}, storage in ${place}, ${thinkMs} ms pause: opponent's app`, [
          ...(await play(3, thinkMs)),
          ...(await play(4, thinkMs)),
        ]);
      }
    } finally {
      await server.stop();
    }
  }
}

const floor = path.join(WORK, "floor");
rmSync(floor, { recursive: true, force: true });
mkdirSync(path.join(floor, "convex"), { recursive: true });
symlinkSync(path.join(OLD, "node_modules"), path.join(floor, "node_modules"));
writeFileSync(
  path.join(floor, "package.json"),
  '{"name":"floor","private":true,"type":"module","dependencies":{"convex":"*"}}',
);
cpSync(path.join(OLD, "game/engine/_generated/wasm.ts"), path.join(floor, "engine-wasm.ts"));
writeFileSync(
  path.join(floor, "convex/schema.ts"),
  `import { defineSchema, defineTable } from "convex/server"; import { v } from "convex/values";
export default defineSchema({ counters: defineTable({ version: v.number() }) });`,
);
const functions = (
  load,
) => `import { mutationGeneric, queryGeneric } from "convex/server"; import { v } from "convex/values";
export const create = mutationGeneric({ args: {}, handler: (ctx) => ctx.db.insert("counters", { version: 0 }) });
export const add = mutationGeneric({ args: { id: v.id("counters") }, handler: async (ctx, { id }) => { ${load}
  const counter = await ctx.db.get(id); await ctx.db.patch(id, { version: counter!.version + 1 }); } });
export const read = queryGeneric({ args: { id: v.id("counters"), player: v.string() }, handler: async (ctx, { id }) => { ${load} return await ctx.db.get(id); } });`;
writeFileSync(path.join(floor, "convex/plain.ts"), functions(""));
writeFileSync(
  path.join(floor, "convex/engine.ts"),
  `import { ENGINE_WASM_BASE64 } from "../engine-wasm";
const load = () => new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(ENGINE_WASM_BASE64), (c) => c.charCodeAt(0))));
${functions("load();")}`,
);

const { ConvexReactClient, anyApi } = await import(
  pathToFileURL(path.join(WORK, "client-convex.mjs"))
);
const server = await startConvex();
try {
  // The target is the disposable server started above, on loopback.
  execFileSync(
    path.join(OLD, "node_modules/.bin/convex"),
    ["dev", "--once", "--typecheck", "disable", "--codegen", "disable"],
    {
      cwd: floor,
      stdio: ["ignore", "ignore", "inherit"],
      env: {
        ...process.env,
        CONVEX_SELF_HOSTED_URL: server.url,
        CONVEX_SELF_HOSTED_ADMIN_KEY: server.adminKey,
      },
    },
  );
  for (const module of ["plain", "engine"]) {
    const clients = [0, 1].map(
      () => new ConvexReactClient(server.url, { unsavedChangesWarning: false, logger: false }),
    );
    const id = await clients[0].mutation(anyApi[module].create, {});
    const seen = [0, 0];
    let wake = () => {};
    clients.forEach((client, seat) => {
      const watch = client.watchQuery(anyApi[module].read, { id, player: String(seat) });
      watch.onUpdate(() => {
        seen[seat] = watch.localQueryResult().version;
        wake();
      });
    });
    const times = [];
    for (let version = 1; version <= 120; version += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const start = performance.now();
      const arrived = new Promise(
        (resolve) => (wake = () => seen[1] >= version && resolve(performance.now() - start)),
      );
      await clients[0].mutation(anyApi[module].add, { id });
      times.push(await arrived);
    }
    note(
      `minimal Convex app, ${module === "plain" ? "one small document" : "and it loads the game engine"}, disk, 100 ms pause`,
      times.slice(20),
    );
    await Promise.all(clients.map((client) => client.close()));
  }
} finally {
  await server.stop();
}
mkdirSync(RESULTS, { recursive: true });
writeFileSync(path.join(RESULTS, "breakdown.json"), `${JSON.stringify(rows, null, 2)}\n`);
process.exit(0);
