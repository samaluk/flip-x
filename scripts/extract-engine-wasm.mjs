// Workers need the engine as a file. It is written from the committed base64, so there is one artifact.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const generated = path.resolve(import.meta.dirname, "../game/engine/_generated");
const source = readFileSync(path.join(generated, "wasm.ts"), "utf8");
const encoded = /ENGINE_WASM_BASE64 =\s*"([^"]+)"/.exec(source)?.[1];
if (!encoded) {
  throw new Error("wasm.ts holds no engine. Run: pnpm exec vp run engine:build");
}
writeFileSync(path.join(generated, "flipx.wasm"), Buffer.from(encoded, "base64"));
