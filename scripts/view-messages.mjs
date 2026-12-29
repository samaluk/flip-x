// next-intl extracts only literal t() calls. Keep one dictionary of the message
// identifiers emitted by Blood and generate those calls for both Next and Vitest.
import { readFileSync, writeFileSync } from "node:fs";
import { format } from "vite-plus/fmt";

import dictionary from "../game/ui/messages.json" with { type: "json" };
const target = new URL("../game/ui/_generated/messages.ts", import.meta.url);
const namespaces = Object.entries(dictionary);
const lines = [
  "// Generated from game/ui/messages.json by pnpm exec vp run i18n:generate.",
  'import { useExtracted } from "next-intl";',
  "export type Lookup = Record<string, (args: Record<string,string>) => string>;",
];

for (const [namespace, messages] of namespaces) {
  if (!/^[A-Za-z]+$/.test(namespace)) throw new Error("Invalid namespace");
  if (namespace === "Errors") lines.push("export");
  lines.push(`function use${namespace}Messages(): Lookup {
    const t = useExtracted(${JSON.stringify(namespace)});
    return {`);
  for (const [key, text] of Object.entries(messages)) {
    const fields = [...new Set(Array.from(text.matchAll(/{(\w+)}/g), (match) => match[1]))];
    const args = fields.length ? `{ ${fields.join(", ")} }` : "";
    const translation = [JSON.stringify(text), args].filter(Boolean).join(", ");
    lines.push(`${JSON.stringify(namespace + "." + key)}: (${args}) => t(${translation}),`);
  }
  lines.push("};}");
}
lines.push("export function useViewMessages(): Lookup {return {");
for (const [namespace] of namespaces)
  if (namespace !== "Errors") lines.push(`...use${namespace}Messages(),`);
lines.push("};}");
const { code, errors } = await format(target.pathname, lines.join("\n"));
if (errors.length) throw new Error(JSON.stringify(errors));
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== code) throw new Error("Run pnpm exec vp run i18n:generate");
} else {
  writeFileSync(target, code);
}
