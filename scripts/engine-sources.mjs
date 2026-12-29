import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const rules = path.join(root, "game/engine/rules");
const inputs = [
  ...readdirSync(rules)
    .filter((name) => /^\w+\.blood$/.test(name) && !name.endsWith("_tests.blood"))
    .toSorted()
    .map((name) => path.join(rules, name)),
  path.join(rules, "package.lock"),
  path.join(root, "game/engine/toolchain/mise.lock"),
  path.join(root, "scripts/engine.sh"),
];

export function engineSourceHash() {
  const hash = createHash("sha256");
  for (const file of inputs) {
    hash
      .update(`${path.relative(root, file)}\0`)
      .update(readFileSync(file))
      .update("\0");
  }
  return hash.digest("hex");
}
