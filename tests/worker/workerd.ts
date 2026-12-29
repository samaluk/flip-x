import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { Miniflare, type MiniflareOptions } from "miniflare";

import {
  compatibilityDate,
  durableObjects as DURABLE_OBJECTS,
  workerName as WORKER,
} from "../../scripts/match-worker.mjs";
import type { MatchState } from "@/game/logic/match-state";

const ROOT = path.resolve(import.meta.dirname, "../..");
async function bundle() {
  const outDir = await mkdtemp(path.join(tmpdir(), "flip-x-worker-"));
  const wrangler = path.join(ROOT, "node_modules/.bin/wrangler");
  const args = ["deploy", path.join(import.meta.dirname, "workerd-entry.ts"), "--dry-run"];
  await promisify(execFile)(process.execPath, ["scripts/prepare-worker.mjs"], { cwd: ROOT });
  const config = path.join(ROOT, ".wrangler/local.json");
  await promisify(execFile)(wrangler, [...args, "--outdir", outDir, "--config", config], {
    cwd: ROOT,
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  });
  const wasm = (await readdir(outDir)).find((file) => file.endsWith(".wasm"))!;
  const read = (file: string) => readFile(path.join(outDir, file));
  const modules = {
    "index.js": { type: "esm" as const, contents: (await read("workerd-entry.js")).toString() },
    [wasm]: { type: "wasm" as const, contents: new Uint8Array(await read(wasm)) },
  };
  await rm(outDir, { recursive: true });
  return modules;
}

let bundled: ReturnType<typeof bundle> | undefined;

export type Answer = {
  accepted?: { version: number };
  rejected?: { _tag: string; expectedVersion?: number; actualVersion?: number };
};
export type CreatedMatch = { matchId: string; lobbyCode: string; outcome: Answer };
export type Variables = Record<string, string>;
type OutboundRequest = { url: string; body: string; answer: () => void };

/** Requests the Worker made to other services. Each waits until the test answers it. */
class OutboundRequests {
  readonly #arrivals: Array<PromiseWithResolvers<OutboundRequest>> = [];
  #count = 0;
  #waitingCount = 0;

  get count() {
    return this.#count;
  }

  get waitingCount() {
    return this.#waitingCount;
  }

  add({ url, body, answer }: OutboundRequest) {
    let isWaiting = true;
    const answerOnce = () => {
      this.#waitingCount -= isWaiting ? 1 : 0;
      isWaiting = false;
      answer();
    };
    this.#arrival(this.#count).resolve({ url, body, answer: answerOnce });
    this.#count += 1;
    this.#waitingCount += 1;
  }

  /** The request at this position, once the Worker makes it. */
  at(position: number) {
    return this.#arrival(position).promise;
  }

  async answerAll() {
    for (let position = 0; position < this.#count; position += 1) {
      (await this.at(position)).answer();
    }
  }

  #arrival(position: number) {
    this.#arrivals[position] ??= Promise.withResolvers<OutboundRequest>();
    return this.#arrivals[position];
  }
}

/** The bundle Wrangler would ship, on the workerd binary Cloudflare runs, with storage on disk. */
export class Workerd {
  #aheadMs = 0;

  private constructor(
    private runtime: Miniflare,
    private readonly options: MiniflareOptions,
    private readonly storage: string,
    readonly url: URL,
    readonly outbound: OutboundRequests,
  ) {}

  static async start(variables: Variables = {}) {
    bundled ??= bundle();
    const storage = await mkdtemp(path.join(tmpdir(), "flip-x-storage-"));
    const outbound = new OutboundRequests();
    const options: MiniflareOptions = {
      port: 0,
      resourcePersistencePath: storage,
      enableDevRegistry: false,
      workers: [
        {
          config: {
            name: WORKER,
            compatibilityDate,
            manifest: { mainModule: "index.js", modules: await bundled },
            env: {
              ...Object.fromEntries(
                Object.entries({ ALLOW_STACKED_DECKS: "true", ...variables }).map(
                  ([name, value]) => [name, { type: "text" as const, value }],
                ),
              ),
              ...Object.fromEntries(
                Object.entries(DURABLE_OBJECTS).map(([name, exportName]) => [
                  name,
                  { type: "durable-object" as const, worker: WORKER, exportName },
                ]),
              ),
            },
            exports: Object.fromEntries(
              Object.values(DURABLE_OBJECTS).map((name) => [
                name,
                { type: "durable-object" as const, storage: "sqlite" as const },
              ]),
            ),
          },
          dev: {
            outboundService: {
              type: "fetcher",
              handler: async (request) => {
                const body = await request.text();
                await new Promise<void>((answer) => {
                  outbound.add({ url: request.url, body, answer });
                });
                return new Response(null, { status: 200 }) as never;
              },
            },
          },
        },
      ],
    };
    const runtime = new Miniflare(options);
    const url = await runtime.ready;
    return new Workerd(runtime, { ...options, port: Number(url.port) }, storage, url, outbound);
  }

  async json<Body = unknown>(route: string, init?: RequestInit) {
    const response = await fetch(new URL(route, this.url), init);
    return { status: response.status, body: (await response.json()) as Body };
  }

  post<Body = unknown>(route: string, body: unknown, headers: Record<string, string> = {}) {
    return this.json<Body>(route, { method: "POST", headers, body: JSON.stringify(body) });
  }

  async createMatch(sessionId: string, hostName: string) {
    return (await this.post<CreatedMatch>("/matches", { sessionId, hostName })).body;
  }

  async send(matchId: string, sessionId: string, request: object, id: string = randomUUID()) {
    const route = `/matches/${matchId}/requests`;
    return (await this.post<Answer>(route, { sessionId, id, request })).body;
  }

  async room(matchId: string) {
    return (await this.json<{ match: MatchState }>(`/test/rooms/${matchId}`)).body;
  }

  /** Moves only the Worker's clock. workerd's own timers keep real time. */
  async advanceClock(ms: number) {
    this.#aheadMs += ms;
    await this.json(`/test/clock/${this.#aheadMs}`);
  }

  /** Drops the room from memory and keeps its sockets, as workerd does with an idle room. */
  async hibernate(matchId: string) {
    await this.runtime.unsafeEvictDurableObject(WORKER, "MatchRoom", {
      name: matchId,
      webSockets: "hibernate",
    });
  }

  async restart() {
    await this.runtime.dispose();
    this.runtime = new Miniflare(this.options);
    await this.runtime.ready;
    await this.advanceClock(0);
  }

  async stop() {
    await this.outbound.answerAll();
    await this.runtime.dispose();
    await rm(this.storage, { recursive: true, force: true });
  }
}
