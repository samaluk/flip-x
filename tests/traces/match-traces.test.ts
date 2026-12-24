import { execFile } from "node:child_process";
import path from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { MATCH_TRACES, type MatchTrace } from "./match-traces";
import { runOnWorkerd } from "./run-on-workerd";

const ROOT = path.resolve(import.meta.dirname, "../..");
const planted = MATCH_TRACES.filter(({ catches }) => catches);

/** Plays one trace with `tear test`, which checks every invariant after every step. */
function runOnTear(trace: MatchTrace, variant: "--fixed" | "--plant-bug") {
  const file = path.join(import.meta.dirname, "traces.system.ts");
  const options = ["--conditions", "development", "--runs", "1", "--no-shrink", variant];
  const env = { ...process.env, MATCH_TRACE: String(MATCH_TRACES.indexOf(trace)), TEAR_DET: "0" };
  return new Promise<{ exitCode: number; report: string }>((resolve) => {
    execFile(
      path.join(ROOT, "node_modules/.bin/tear"),
      ["test", file, ...options],
      { cwd: ROOT, env },
      (error, stdout, stderr) =>
        resolve({ exitCode: Number(error?.code ?? 0), report: `${stdout}\n${stderr}` }),
    );
  });
}

describe("match traces on Tear's emulated Workers", () => {
  it.concurrent.each(MATCH_TRACES)("$name", async (trace) => {
    const { exitCode, report } = await runOnTear(trace, "--fixed");
    expect(exitCode, report).toBe(0);
  });

  it.concurrent.each(planted)("catches the planted bug: $name", async (trace) => {
    const { exitCode, report } = await runOnTear(trace, "--plant-bug");
    expect(exitCode).toBe(1);
    expect(report).toContain(`failed: assert:${trace.catches!.failure}`);
  });
});

describe("match traces on real workerd", () => {
  it.concurrent.each(MATCH_TRACES)("$name", async (trace) => {
    expect(await runOnWorkerd(trace)).toEqual(trace.expected);
  });

  it.concurrent.each(planted)("has the planted bug too: $name", async (trace) => {
    expect(await runOnWorkerd(trace, trace.catches!.bug)).not.toEqual(trace.expected);
  });
});
