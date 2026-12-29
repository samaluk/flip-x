/* oxlint-disable landmines/no-test-doubles -- Moves the clock of the player's browser. */
import net from "node:net";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { MatchConnection } from "@/game/client/match-connection";
import { HEARTBEAT_MS, type MatchRequest } from "@/game/protocol/match-protocol";
import { stackedDeck } from "@/tests/builders/cards";
import { sessionOf } from "@/tests/builders/match-table";

import { Workerd } from "./workerd";

const host = sessionOf("Host");
const guest = sessionOf("Guest");
const SOON_MS = 1_000;

/** A network path to the server. Connections made before it dies stay open, and carry nothing. */
class NetworkPath {
  #isBlocked = false;
  readonly #connections = new Set<{ isDead: boolean; ends: net.Socket[] }>();

  private constructor(
    private readonly listener: net.Server,
    readonly url: string,
  ) {}

  static async to(server: URL) {
    const listener = net.createServer();
    await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
    const { port } = listener.address() as net.AddressInfo;
    const path = new NetworkPath(listener, `http://127.0.0.1:${port}`);
    listener.on("connection", (client) => path.#join(client, server));
    return path;
  }

  get connectionCount() {
    return this.#connections.size;
  }

  get liveConnectionCount() {
    return [...this.#connections].filter(({ ends }) => ends.every((end) => !end.destroyed)).length;
  }

  /** While blocked, a new connection opens and never gets an answer. */
  block(isBlocked: boolean) {
    this.#isBlocked = isBlocked;
  }

  dieSilently() {
    this.#connections.forEach((connection) => {
      connection.isDead = true;
    });
  }

  stop() {
    this.listener.close();
    this.#connections.forEach(({ ends }) => ends.forEach((end) => end.destroy()));
  }

  #join(client: net.Socket, { hostname, port }: URL) {
    const server = net.connect(Number(port), hostname);
    const connection = { isDead: this.#isBlocked, ends: [client, server] };
    this.#connections.add(connection);
    for (const [from, to] of [
      [client, server],
      [server, client],
    ] as const) {
      from.on("data", (data) => connection.isDead || to.write(data));
      from.on("close", () => connection.isDead || to.destroy());
      from.on("error", () => from.destroy());
    }
  }
}

let server: Workerd;

beforeAll(async () => {
  server = await Workerd.start();
}, 60_000);
afterAll(() => server.stop());
afterEach(() => {
  vi.useRealTimers();
});

/** The guest's app after their connection died unnoticed and the host changed the match. */
async function openStaleTable() {
  const { matchId } = await server.createMatch(host, "Host");
  await server.send(matchId, guest, { type: "JOIN", playerName: "Guest" });
  const path = await NetworkPath.to(server.url);
  const connection = new MatchConnection(path.url, matchId, guest);
  const version = () => connection.getView().snapshot?.version;
  connection.connect();
  await expect.poll(version).toBe(0);
  path.dieSilently();
  const start: MatchRequest = { type: "START_MATCH", expectedVersion: 0 };
  expect(await server.send(matchId, host, start)).toEqual({ accepted: { version: 1 } });
  expect(connection.getView()).toMatchObject({ isConnected: true, snapshot: { version: 0 } });
  return {
    connection,
    version,
    close: () => {
      connection.disconnect();
      path.stop();
    },
  };
}

describe("a connection that died without closing", () => {
  it("is replaced as soon as the network returns", async () => {
    const { connection, version, close } = await openStaleTable();

    connection.reconnect();

    expect(connection.getView().isConnected).toBe(false);
    await expect.poll(version, { timeout: SOON_MS }).toBe(1);
    expect(connection.getView().isConnected).toBe(true);
    close();
  });

  it("is replaced when the page comes back after missing a heartbeat", async () => {
    const { connection, version, close } = await openStaleTable();
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 13_000 });

    connection.resume();

    await expect.poll(version, { timeout: SOON_MS }).toBe(1);
    close();
  });

  it("is kept when the page comes back before a heartbeat is missed", async () => {
    const { connection, close } = await openStaleTable();
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 9_000 });

    connection.resume();

    expect(connection.getView().isConnected).toBe(true);
    close();
  });
});

it("gives up on a connection that never opens after one heartbeat", async () => {
  const { matchId } = await server.createMatch(host, "Host");
  const path = await NetworkPath.to(server.url);
  const connection = new MatchConnection(path.url, matchId, host);
  const snapshot = () => connection.getView().snapshot;
  path.block(true);
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  connection.connect();
  await expect.poll(() => path.connectionCount).toBe(1);
  path.block(false);

  vi.advanceTimersByTime(HEARTBEAT_MS);
  vi.useRealTimers();

  await expect.poll(snapshot, { timeout: SOON_MS }).toMatchObject({ matchId });
  connection.disconnect();
  path.stop();
});

describe("a healthy connection when the network returns", () => {
  const RETURNS = 20;

  it.each([
    ["all at once", () => {}],
    ["while each new connection opens", () => new Promise((resolve) => setImmediate(resolve))],
    ["after each new connection opened", null],
  ])("makes one move and keeps one connection through repeated returns %s", async (_, pause) => {
    const { matchId } = await server.createMatch(host, "Host");
    await server.send(matchId, guest, { type: "JOIN", playerName: "Guest" });
    const drawPile = stackedDeck([1, 7, 4, 5, 6]);
    const deterministicStart = { roundSeed: { drawPile } };
    await server.send(matchId, host, {
      type: "START_MATCH",
      expectedVersion: 0,
      deterministicStart,
    });
    const path = await NetworkPath.to(server.url);
    const player = new MatchConnection(path.url, matchId, host);
    const opponent = new MatchConnection(server.url.href, matchId, guest);
    const versions: number[] = [];
    player.subscribe(() => versions.push(player.getView().snapshot?.version ?? 0));
    player.connect();
    opponent.connect();
    await expect.poll(() => opponent.getView().snapshot?.players[0]?.isOnline).toBe(true);
    await expect.poll(() => player.getView().snapshot?.version).toBe(1);

    const reply = player.request({ type: "TAKE_TURN", expectedVersion: 1, action: "hit" });
    expect(player.getView().onScreen?.optimisticTurn).toEqual({
      action: "hit",
      playerId: player.getView().snapshot?.viewerPlayerId,
    });
    expect(player.getView().snapshot?.optimisticTurn).toBeUndefined();
    for (let count = 0; count < RETURNS; count += 1) {
      player.reconnect();
      await (pause
        ? pause()
        : expect.poll(() => player.getView().isConnected, { interval: 5 }).toBe(true));
    }

    expect(await reply).toMatchObject({ success: { version: 2 } });
    await expect.poll(() => path.liveConnectionCount).toBe(1);
    await expect.poll(() => player.getView().snapshot?.players[1]?.isOnline).toBe(true);
    await expect.poll(() => opponent.getView().snapshot?.players[0]?.isOnline).toBe(true);
    expect(player.getView()).toMatchObject({ isConnected: true, pending: [] });
    expect(player.getView().onScreen).toBe(player.getView().snapshot);
    expect(versions).toEqual(versions.toSorted((left, right) => left - right));
    expect(path.connectionCount).toBeLessThanOrEqual(1 + RETURNS);
    const { match } = await server.room(matchId);
    expect(match).toMatchObject({ version: 2, hands: [{ pointsAtRisk: 5 }, { pointsAtRisk: 7 }] });
    for (const { snapshot } of [player.getView(), opponent.getView()]) {
      expect(snapshot).toMatchObject({
        version: 2,
        players: [{ pointsAtRisk: 5 }, { pointsAtRisk: 7 }],
      });
    }
    player.disconnect();
    opponent.disconnect();
    path.stop();
  });
});

it("greets the room before flushing requests queued offline in submission order", async () => {
  const { matchId } = await server.createMatch(host, "Host");
  const client = new MatchConnection(server.url.href, matchId, host);
  const update = (expectedVersion: number, targetScore: number) =>
    client.request({ type: "UPDATE_SETTINGS", expectedVersion, patch: { targetScore } });
  const first = update(0, 250);
  const second = update(1, 300);
  expect(client.getView().pending).toHaveLength(2);
  client.connect();
  try {
    await Promise.all([first, second]);
    expect(client.getView()).toMatchObject({
      pending: [],
      snapshot: { version: 2, targetScore: 300 },
    });
  } finally {
    client.disconnect();
  }
});
