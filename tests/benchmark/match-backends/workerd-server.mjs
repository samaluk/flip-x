/** The bundle Wrangler would deploy, on workerd, in a process of its own. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { Miniflare } from "miniflare";

import { PORTS, WORK } from "./settings.mjs";

const [, , storage] = process.argv;
const bundle = path.join(WORK, "worker");
const wasm = readdirSync(bundle).find((file) => file.endsWith(".wasm"));
const name = "flip-x-matches";
const objects = {
  MATCH_ROOMS: "MatchRoom",
  LOBBY_CODES: "LobbyCode",
  SESSION_LIMITS: "SessionLimits",
};

const runtime = new Miniflare({
  host: "127.0.0.1",
  port: PORTS.workerd,
  resourcePersistencePath: storage,
  enableDevRegistry: false,
  // Otherwise Miniflare downloads sample request metadata from Cloudflare.
  cf: false,
  workers: [
    {
      config: {
        name,
        compatibilityDate: "2026-12-01",
        manifest: {
          mainModule: "index.js",
          modules: {
            "index.js": {
              type: "esm",
              contents: readFileSync(path.join(bundle, "index.js"), "utf8"),
            },
            [wasm]: {
              type: "wasm",
              contents: new Uint8Array(readFileSync(path.join(bundle, wasm))),
            },
          },
        },
        env: {
          ALLOW_STACKED_DECKS: { type: "text", value: "true" },
          ...Object.fromEntries(
            Object.entries(objects).map(([key, exportName]) => [
              key,
              { type: "durable-object", worker: name, exportName },
            ]),
          ),
        },
        exports: Object.fromEntries(
          Object.values(objects).map((key) => [key, { type: "durable-object", storage: "sqlite" }]),
        ),
      },
    },
  ],
});
await runtime.ready;
process.send?.("ready");
process.on("SIGTERM", async () => {
  await runtime.dispose();
  process.exit(0);
});
