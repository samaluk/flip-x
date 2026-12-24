import { readdirSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError, convexToJson, jsonToConvex, type JSONValue } from "convex/values";

import convexSchema from "@/confect/_generated/convexSchema";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "../..");
const requireFromApp = createRequire(import.meta.filename);
const componentDirectory = (packageName: string, resolveFrom = requireFromApp) =>
  path.dirname(resolveFrom.resolve(`${packageName}/convex.config.js`));
const presenceDirectory = componentDirectory("@convex-dev/presence");
const batchWorkerDirectory = componentDirectory(
  "@convex-dev/batch-worker",
  createRequire(path.join(realpathSync(presenceDirectory), "convex.config.js")),
);
const COMPONENT_DIRECTORIES = {
  migrations: componentDirectory("@convex-dev/migrations"),
  presence: presenceDirectory,
  "presence/batchWorker": batchWorkerDirectory,
  rateLimiter: componentDirectory("@convex-dev/rate-limiter"),
  "rateLimiter/batchWorker": batchWorkerDirectory,
  convexCascadingDeletes: componentDirectory("@sholajegede/convex-cascading-deletes"),
};

const NEVER_CALLED = /\.(d|test)\.ts$|(^|\/)(convex\.config|test|crons)\.(ts|js)$/;

async function loadModules(directory: string, prefix: string) {
  const files = readdirSync(directory, { recursive: true, encoding: "utf8" }).filter(
    (file) => /\.(ts|js)$/.test(file) && !NEVER_CALLED.test(file),
  );
  const loaded = await Promise.all(
    files.map(async (file) => {
      const module = await import(
        /* @vite-ignore */ pathToFileURL(path.join(directory, file)).href
      );
      return [`${prefix}${file}`, async () => module] as const;
    }),
  );
  return Object.fromEntries(loaded);
}

const appModules = await loadModules(path.join(PROJECT_ROOT, "convex"), "../convex/");
const componentModules = await Promise.all(
  Object.entries(COMPONENT_DIRECTORIES).map(async ([name, directory]) => {
    const { default: schema } = await import(
      /* @vite-ignore */ pathToFileURL(path.join(directory, "schema.js")).href
    );
    return { name, schema, modules: await loadModules(directory, "./component/") };
  }),
);

export type CallArgs = Record<string, unknown>;
type AddQuery = { type: "Add"; queryId: number; udfPath: string; args: [JSONValue] };
export type MutationFrame = {
  type: "Mutation";
  requestId: number;
  udfPath: string;
  args: [JSONValue];
};
type ClientFrame =
  | { type: "Connect"; sessionId: string }
  | {
      type: "ModifyQuerySet";
      newVersion: number;
      modifications: Array<AddQuery | { type: "Remove"; queryId: number }>;
    }
  | MutationFrame
  | { type: "Authenticate" | "Event" | "Action" };

export type MutationOutcome =
  | { success: true; result: JSONValue }
  | { success: false; result: string; errorData: JSONValue };

export type Command = {
  player: string;
  path: string;
  expectedVersion: number;
  outcome: string;
  advanced: boolean;
  redelivered: boolean;
  repeatsFirstReply: boolean;
};

type WatchedQuery = { udfPath: string; args: CallArgs; lastValue: string | null };

function encodeTimestamp(timestamp: number) {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(BigInt(timestamp));
  return bytes.toString("base64");
}

export class SyncBackend {
  readonly commands: Command[] = [];
  readonly connections: Connection[] = [];
  timestamp = 1;
  readonly #firstReplies = new Map<string, MutationOutcome>();
  readonly #answered = new Map<string, MutationOutcome & { timestamp: number }>();
  readonly #convex;

  constructor() {
    this.#convex = convexTest(convexSchema, appModules);
    for (const { name, schema, modules } of componentModules) {
      this.#convex.registerComponent(name, schema, modules);
    }
  }

  query(udfPath: string, args: CallArgs) {
    return this.#convex.query(makeFunctionReference<"query">(udfPath), args);
  }

  mutation(udfPath: string, args: CallArgs) {
    return this.#convex.mutation(makeFunctionReference<"mutation">(udfPath), args);
  }

  async answer(connection: Connection, frame: MutationFrame) {
    const requestKey = `${connection.clientSessionId}/${frame.requestId}`;
    const earlier = this.#answered.get(requestKey);
    if (earlier) {
      return earlier;
    }
    const outcome = await this.execute(connection.player, frame, false);
    if (outcome.success) {
      this.timestamp += 1;
    }
    const answer = { ...outcome, timestamp: this.timestamp };
    this.#answered.set(requestKey, answer);
    return answer;
  }

  async execute(
    player: string,
    { udfPath, args: [encodedArgs] }: MutationFrame,
    redelivered: boolean,
  ): Promise<MutationOutcome> {
    const args = jsonToConvex(encodedArgs) as CallArgs;
    const { outcome, reply, version } = await this.#run(udfPath, args);
    if (typeof args.expectedVersion === "number") {
      this.commands.push({
        player,
        path: udfPath,
        expectedVersion: args.expectedVersion,
        outcome,
        advanced: version !== null && version !== args.expectedVersion,
        redelivered,
        repeatsFirstReply: this.#repeatsFirstReply(args.idempotencyKey, reply),
      });
    }
    return reply;
  }

  #repeatsFirstReply(idempotencyKey: unknown, reply: MutationOutcome) {
    if (typeof idempotencyKey !== "string") {
      return true;
    }
    const first = this.#firstReplies.get(idempotencyKey) ?? reply;
    this.#firstReplies.set(idempotencyKey, first);
    return first.success ? isDeepStrictEqual(reply, first) : !reply.success;
  }

  async #run(udfPath: string, args: CallArgs) {
    try {
      const result = await this.mutation(udfPath, args);
      const reply: MutationOutcome = { success: true, result: convexToJson(result) };
      return { outcome: "accepted", reply, version: Number(result?.version) };
    } catch (error) {
      if (!(error instanceof ConvexError)) {
        throw error;
      }
      const errorData = convexToJson(error.data);
      const reply: MutationOutcome = { success: false, result: error.message, errorData };
      return { outcome: String(error.data._tag), reply, version: null };
    }
  }

  async publish() {
    for (const connection of this.connections) {
      await connection.pushTransition();
    }
  }
}

type SocketHandlers = {
  onopen: (() => void) | null;
  onclose: ((event: { code: number; reason: string }) => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
};

export class Connection {
  clientSessionId = "";
  hasNetwork = true;
  lastMutation: MutationFrame | null = null;
  toServer: string[] = [];
  toClient: string[] = [];
  #socket: SocketHandlers | null = null;
  #version = { querySet: 0, identity: 0, timestamp: 0 };
  #queries = new Map<number, WatchedQuery>();

  constructor(
    readonly backend: SyncBackend,
    readonly player: string,
  ) {
    backend.connections.push(this);
  }

  get isOpen() {
    return this.#socket !== null;
  }

  readonly webSocketConstructor = (() => {
    const connection = this;
    return class {
      onopen: SocketHandlers["onopen"] = null;
      onclose: SocketHandlers["onclose"] = null;
      onmessage: SocketHandlers["onmessage"] = null;
      constructor() {
        queueMicrotask(() => connection.#connect(this));
      }
      send(frame: string) {
        connection.toServer.push(frame);
      }
      close() {
        connection.#forget();
        queueMicrotask(() => this.onclose?.({ code: 1000, reason: "" }));
      }
    };
  })();

  #connect(socket: SocketHandlers) {
    if (!this.hasNetwork) {
      socket.onclose?.({ code: 1006, reason: "" });
      return;
    }
    this.#forget();
    this.#socket = socket;
    socket.onopen?.();
  }

  #forget() {
    this.#socket = null;
    this.toServer = [];
    this.toClient = [];
    this.#queries.clear();
    this.#version = { querySet: 0, identity: 0, timestamp: 0 };
  }

  queuedCommands(after: number) {
    return this.toServer
      .slice(after)
      .map((data) => JSON.parse(data) as ClientFrame)
      .filter((frame) => frame.type === "Mutation")
      .map((frame) => jsonToConvex(frame.args[0]) as { expectedVersion: number });
  }

  loseSocket() {
    const socket = this.#socket;
    this.hasNetwork = false;
    this.#forget();
    socket?.onclose?.({ code: 1006, reason: "" });
  }

  deliverToClient() {
    const data = this.toClient.shift();
    if (data !== undefined) {
      this.#socket?.onmessage?.({ data });
    }
  }

  async deliverToServer() {
    const data = this.toServer.shift();
    if (data === undefined) {
      return;
    }
    const frame = JSON.parse(data) as ClientFrame;
    switch (frame.type) {
      case "Connect":
        this.clientSessionId = frame.sessionId;
        return;
      case "ModifyQuerySet":
        for (const change of frame.modifications) {
          if (change.type === "Add") {
            const args = jsonToConvex(change.args[0]) as CallArgs;
            this.#queries.set(change.queryId, { udfPath: change.udfPath, args, lastValue: null });
          } else {
            this.#queries.delete(change.queryId);
          }
        }
        await this.pushTransition(frame.newVersion);
        return;
      case "Mutation": {
        if ("expectedVersion" in (jsonToConvex(frame.args[0]) as CallArgs)) {
          this.lastMutation = frame;
        }
        const { timestamp, ...outcome } = await this.backend.answer(this, frame);
        this.toClient.push(
          JSON.stringify({
            type: "MutationResponse",
            requestId: frame.requestId,
            logLines: [],
            ts: encodeTimestamp(timestamp),
            ...outcome,
          }),
        );
        await this.backend.publish();
        return;
      }
      default:
        return;
    }
  }

  async redeliverLastMutation() {
    if (this.lastMutation) {
      await this.backend.execute(this.player, this.lastMutation, true);
    }
  }

  async pushTransition(querySet = this.#version.querySet) {
    if (!this.#socket) {
      return;
    }
    const endVersion = { querySet, identity: 0, timestamp: this.backend.timestamp };
    const modifications = [];
    for (const [queryId, query] of this.#queries) {
      const value = JSON.stringify(
        convexToJson(await this.backend.query(query.udfPath, query.args)),
      );
      if (value !== query.lastValue) {
        query.lastValue = value;
        modifications.push({
          type: "QueryUpdated",
          queryId,
          value: JSON.parse(value),
          logLines: [],
          journal: null,
        });
      }
    }
    const wireVersion = ({ timestamp, ...version }: typeof endVersion) => ({
      ...version,
      ts: encodeTimestamp(timestamp),
    });
    this.toClient.push(
      JSON.stringify({
        type: "Transition",
        startVersion: wireVersion(this.#version),
        endVersion: wireVersion(endVersion),
        modifications,
      }),
    );
    this.#version = endVersion;
  }
}
