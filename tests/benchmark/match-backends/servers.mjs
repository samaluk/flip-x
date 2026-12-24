import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import path from "node:path";

import { PORTS, SERVER_CPUS, TEMPLATE, WORK } from "./settings.mjs";

const once = (emitter, event) => new Promise((resolve) => emitter.once(event, resolve));

/** Another server here would be measured instead of ours. Never stops it, since it may be someone else's. */
function refuseOccupied(port) {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", () =>
      reject(new Error(`Port ${port} is in use. Find its owner with: ss -ltnp 'sport = :${port}'`)),
    );
    probe.listen(port, "127.0.0.1", () => probe.close(resolve));
  });
}

async function untilReachable(url, child) {
  for (;;) {
    if (child.exitCode !== null || child.signalCode !== null)
      throw new Error(`The server for ${url} exited while starting`);
    try {
      await (await fetch(url)).arrayBuffer();
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
}

function pinned(command, args, options = {}) {
  return spawn("taskset", ["-c", SERVER_CPUS, command, ...args], {
    stdio: ["ignore", "ignore", "inherit"],
    ...options,
  });
}

const CONVEX = JSON.parse(readFileSync(path.join(TEMPLATE, "config.json"), "utf8"));
/** The release the CLI chose for this project. */
export const CONVEX_VERSION = CONVEX.backendVersion;
const CONVEX_BINARY = path.join(
  homedir(),
  ".cache/convex/binaries",
  CONVEX_VERSION,
  "convex-local-backend",
);
const storageRoot = (where) => mkdtempSync(path.join(where ?? WORK, "store-"));

/** The backend binary itself, on a copy of the freshly deployed functions, without the CLI. */
export async function startConvex({ store = null, where } = {}) {
  const storage = store ?? storageRoot(where);
  if (!store) cpSync(TEMPLATE, storage, { recursive: true });
  const { deploymentName, instanceSecret, adminKey } = CONVEX;
  const args = [
    "--interface",
    "127.0.0.1",
    "--port",
    PORTS.convex,
    "--site-proxy-port",
    PORTS.convexSite,
  ];
  args.push("--instance-name", deploymentName, "--instance-secret", instanceSecret);
  args.push("--disable-beacon", "--local-storage", path.join(storage, "convex_local_storage"));
  args.push(path.join(storage, "convex_local_backend.sqlite3"));
  const url = `http://127.0.0.1:${PORTS.convex}`;
  await refuseOccupied(PORTS.convex);
  await refuseOccupied(PORTS.convexSite);
  const child = pinned(CONVEX_BINARY, args.map(String), { stdio: "ignore" });
  await untilReachable(`${url}/version`, child);
  // The backend ignores SIGTERM and shuts down cleanly on SIGINT, like Ctrl-C.
  return server(child, url, storage, { adminKey, signal: "SIGINT" });
}

export async function startWorkerd({ store = null, where } = {}) {
  const storage = store ?? storageRoot(where);
  await refuseOccupied(PORTS.workerd);
  const child = pinned(
    process.execPath,
    [path.join(import.meta.dirname, "workerd-server.mjs"), storage],
    {
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    },
  );
  await Promise.race([
    once(child, "message"),
    once(child, "exit").then(() => Promise.reject(new Error("workerd exited while starting"))),
  ]);
  return server(child, `http://127.0.0.1:${PORTS.workerd}`, storage);
}

function server(child, url, storage, { signal = "SIGTERM", ...extra } = {}) {
  return {
    url,
    storage,
    pid: child.pid,
    ...extra,
    stop: async ({ keep = false } = {}) => {
      const exited = once(child, "exit");
      child.kill(signal);
      await exited;
      if (!keep) rmSync(storage, { recursive: true, force: true });
    },
  };
}
