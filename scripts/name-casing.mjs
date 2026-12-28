import { writeFileSync } from "node:fs";

if (process.versions.unicode !== "17.0")
  throw new Error("Use the repository's pinned Node version");

const properties = { CASED: /\p{Cased}/u, CASE_IGNORABLE: /\p{Case_Ignorable}/u };
const tables = Object.entries(properties).map(([name, property]) => {
  const values = [];
  let inside = false;
  for (let cp = 0; cp <= 0x10ffff; cp++) {
    const matches = property.test(String.fromCodePoint(cp));
    if (inside === matches) continue;
    values.push("0x" + cp.toString(16));
    inside = matches;
  }
  const lines = [];
  for (let i = 0; i < values.length; i += 12)
    lines.push("    " + values.slice(i, i + 12).join(", ") + ",");
  return `const ${name}: [u32; ${values.length}] = [\n${lines.join("\n")}\n]`;
});

writeFileSync(
  new URL("../game/engine/rules/casing_data.blood", import.meta.url),
  ["namespace flipx.wire", ...tables].join("\n\n") + "\n",
);
