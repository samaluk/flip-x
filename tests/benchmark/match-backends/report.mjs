/** Summarises saved results: `node report.mjs results/pairs-think-100.json`. */
import { readFileSync } from "node:fs";

export function quantile(values, q) {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (sorted.length - 1) * q;
  const low = Math.floor(at);
  return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (at - low);
}
const ms = (value) => value.toFixed(1);
const row = (label, values) =>
  `| ${label} | ${values.length} | ${ms(quantile(values, 0.5))} | ${ms(quantile(values, 0.95))} | ${ms(Math.max(...values))} |`;

export function summarize({ runs }) {
  const of = (backend) => runs.filter((run) => run.backend === backend);
  const warm = (backend, key) =>
    of(backend).flatMap((run) => run.warm.map((sample) => sample[key]));
  const cold = (backend, pick) => of(backend).flatMap((run) => run.cold.map(pick));
  const measures = [
    ["opponent's app has the new table", "opponentTable"],
    ["opponent's socket receives it", "opponentFrame"],
    ["own app has the new table", "ownTable"],
    ["server's answer arrives (acknowledgement)", "answerFrame"],
  ];
  const lines = [
    "| Measure (ms from sending) | n | p50 | p95 | max |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const [label, key] of measures) {
    for (const backend of ["convex", "worker"])
      lines.push(row(`${backend}: ${label}`, warm(backend, key)));
  }
  for (const [label, pick] of [
    ["cold, reconnect after a server restart", (c) => c.connected],
    ["cold, opponent sees the first command", (c) => c.first.opponentTable],
    ["cold, opponent sees the second command", (c) => c.second.opponentTable],
  ]) {
    for (const backend of ["convex", "worker"])
      lines.push(row(`${backend}: ${label}`, cold(backend, pick)));
  }
  const ratios = Map.groupBy(runs, (run) => run.pair)
    .values()
    .filter((pair) => pair.length === 2)
    .map((pair) => {
      const p = (backend, q) =>
        quantile(
          pair.find((run) => run.backend === backend).warm.map((s) => s.opponentTable),
          q,
        );
      return [p("convex", 0.5) / p("worker", 0.5), p("convex", 0.95) / p("worker", 0.95)];
    })
    .toArray();
  const range = (index) =>
    `${ms(Math.min(...ratios.map((r) => r[index])))}x to ${ms(Math.max(...ratios.map((r) => r[index])))}x`;
  const cpu = (backend) =>
    ms(
      of(backend).reduce((sum, run) => sum + run.serverCpuMs, 0) / warm(backend, "version").length,
    );
  if (ratios.length > 0)
    lines.push(
      "",
      `Convex / Worker per pair (${ratios.length}), opponent's app: p50 ${range(0)}, p95 ${range(1)}.`,
    );
  lines.push(`Server CPU per command: convex ${cpu("convex")} ms, worker ${cpu("worker")} ms.`);
  return lines.join("\n");
}

if (import.meta.main) console.log(summarize(JSON.parse(readFileSync(process.argv[2], "utf8"))));
