import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { engineSourceHash } from "./engine-sources.mjs";

const wasm = readFileSync(process.argv[2]);
const target = path.resolve(import.meta.dirname, "../game/engine/_generated/wasm.ts");

writeFileSync(
  target,
  [
    `export const ENGINE_SOURCE_HASH = "${engineSourceHash()}";`,
    `export const ENGINE_WASM_BASE64 =`,
    `  "${wasm.toString("base64")}";`,
    "",
  ].join("\n"),
);
console.log(`Embedded ${wasm.length} bytes in ${path.relative(process.cwd(), target)}`);
