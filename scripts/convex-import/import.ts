/**
 * Copies every match of a Convex export to the match Worker. Running it again changes nothing.
 *
 * docs/convex-cutover.md says how to make the export.
 * IMPORT_TOKEN=... bun scripts/convex-import/import.ts export https://matches.example.workers.dev
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

import * as Schema from "effect/Schema";

import { convertMatch, ConvexTables } from "./convert";

const [, , exportDir, workerUrl] = process.argv;
const token = process.env.IMPORT_TOKEN;
if (!exportDir || !workerUrl || !token) {
  throw new Error("Usage: IMPORT_TOKEN=... bun import.ts <unpacked export> <Worker URL>");
}

async function rowsOf(directory: string, table: string): Promise<unknown[]> {
  const lines = await readFile(path.join(directory, table, "documents.jsonl"), "utf8");
  return lines
    .split("\n")
    .filter(Boolean)
    .map((line): unknown => JSON.parse(line));
}

const names = Object.keys(ConvexTables.fields);
const tables = Schema.decodeUnknownSync(ConvexTables)(
  Object.fromEntries(
    await Promise.all(names.map(async (name) => [name, await rowsOf(exportDir, name)])),
  ),
);

const Imported = Schema.Struct({ imported: Schema.Boolean, hasLobbyCode: Schema.Boolean });
const decodeImported = Schema.decodeUnknownSync(Imported);
const results = { imported: 0, "already there": 0, "reachable only by link": 0 };
for (const row of tables.matches) {
  const match = convertMatch(tables, row);
  const response = await fetch(new URL(`/matches/${match.matchId}/import`, workerUrl), {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(match),
  });
  if (response.status !== 201 && response.status !== 409) {
    throw new Error(`Match ${match.matchId}: ${response.status} ${await response.text()}`);
  }
  const { imported, hasLobbyCode } = decodeImported(await response.json());
  results[imported ? "imported" : "already there"] += 1;
  if (!hasLobbyCode) {
    results["reachable only by link"] += 1;
    console.warn(`Another match already uses ${match.lobbyCode}, the code of ${match.matchId}`);
  }
}
console.log(results);
