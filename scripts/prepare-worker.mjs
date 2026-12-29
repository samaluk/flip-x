import { mkdirSync, writeFileSync } from "node:fs";

import "./extract-engine-wasm.mjs";
import { compatibilityDate, durableObjects, workerName } from "./match-worker.mjs";

// Wrangler is only the local workerd launcher and offline bundler. Alchemy
// handles migrations against the live bindings, including the original v1.
const directory = new URL("../.wrangler/", import.meta.url);
mkdirSync(directory, { recursive: true });
writeFileSync(
  new URL("local.json", directory),
  JSON.stringify({
    name: workerName,
    main: "../worker/index.ts",
    compatibility_date: compatibilityDate,
    durable_objects: {
      bindings: Object.entries(durableObjects).map(([name, class_name]) => ({ name, class_name })),
    },
    migrations: [{ tag: "v1", new_sqlite_classes: Object.values(durableObjects) }],
  }),
);
