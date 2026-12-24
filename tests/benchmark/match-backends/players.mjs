/** Two players of one match on either backend, with a timestamp for everything that happens. */
import path from "node:path";
import { pathToFileURL } from "node:url";

import { WORK } from "./settings.mjs";

const { ConvexReactClient, anyApi } = await import(
  pathToFileURL(path.join(WORK, "client-convex.mjs"))
);
const { MatchConnection } = await import(pathToFileURL(path.join(WORK, "client-worker.mjs")));
const RealWebSocket = globalThis.WebSocket;
export const now = () => performance.now();

/** Notes when each frame leaves and arrives, before the client library sees it. */
function tappedSocket(frames) {
  return class extends RealWebSocket {
    constructor(...args) {
      super(...args);
      this.addEventListener("message", ({ data }) => frames.push({ at: now(), way: "in", data }));
    }
    send(data) {
      frames.push({ at: now(), way: "out", data });
      super.send(data);
    }
  };
}

class Player {
  frames = [];
  snapshot = null;
  #waiting = [];

  show(snapshot) {
    this.snapshot = snapshot;
    const at = now();
    this.#waiting = this.#waiting.filter(({ version, resolve }) => {
      if (snapshot.version < version) return true;
      resolve(at);
      return false;
    });
  }

  /** When the client library first handed the app a table of at least this version. */
  sees(version) {
    if (this.snapshot?.version >= version) return Promise.resolve(now());
    return new Promise((resolve) => this.#waiting.push({ version, resolve }));
  }
}

let games = 0;
const sessionsFor = (label) => {
  games += 1;
  return ["ada", "sam"].map((name) => `${label}-${process.pid}-${games}-${name}`);
};
let keys = 0;
const newKey = () => `key-${process.pid}-${(keys += 1)}`;
const targetId = (player, seat) => player.snapshot.players[seat].playerId;

async function openConvex(url, { firstDeck }) {
  const sessions = sessionsFor("convex");
  const players = sessions.map(() => new Player());
  const clients = players.map(
    (player) =>
      new ConvexReactClient(url, {
        webSocketConstructor: tappedSocket(player.frames),
        unsavedChangesWarning: false,
        logger: false,
      }),
  );
  const { matchId } = await clients[0].mutation(anyApi.matches.createMatch, {
    hostName: "Ada",
    sessionId: sessions[0],
  });
  await clients[1].mutation(anyApi.matches.joinMatch, {
    matchId,
    playerName: "Sam",
    sessionId: sessions[1],
  });
  await clients[0].mutation(anyApi.matches.startMatch, {
    matchId,
    sessionId: sessions[0],
    expectedVersion: 0,
    idempotencyKey: newKey(),
    deterministicStart: { roundSeed: { drawPile: firstDeck } },
  });
  return attachConvex(url, { matchId, sessions }, { players, clients });
}

async function attachConvex(url, { matchId, sessions }, given) {
  const players = given?.players ?? sessions.map(() => new Player());
  const clients =
    given?.clients ??
    players.map(
      (player) =>
        new ConvexReactClient(url, {
          webSocketConstructor: tappedSocket(player.frames),
          unsavedChangesWarning: false,
          logger: false,
        }),
    );
  const stops = players.map((player, seat) => {
    const watch = clients[seat].watchQuery(anyApi.matches.getMatchSnapshot, {
      matchId,
      sessionId: sessions[seat],
    });
    const read = () => {
      const snapshot = watch.localQueryResult();
      if (snapshot) player.show(snapshot);
    };
    const stop = watch.onUpdate(read);
    read();
    return stop;
  });
  await Promise.all(players.map((player) => player.sees(1)));
  return {
    match: { matchId, sessions },
    players,
    send(seat, command) {
      const base = {
        matchId,
        sessionId: sessions[seat],
        expectedVersion: players[seat].snapshot.version,
        idempotencyKey: newKey(),
      };
      switch (command.type) {
        case "TAKE_TURN":
          return clients[seat].mutation(anyApi.turns.takeTurn, { ...base, action: command.action });
        case "RESOLVE_ACTION":
          return clients[seat].mutation(anyApi.turns.resolveAction, {
            ...base,
            targetPlayerId: targetId(players[seat], command.target),
          });
        default:
          return clients[seat].mutation(anyApi.rounds.startNextRound, {
            ...base,
            deterministicStart: command.deterministicStart,
          });
      }
    },
    close: async () => {
      stops.forEach((stop) => stop());
      await Promise.all(clients.map((client) => client.close()));
    },
  };
}

async function post(url, route, body) {
  const response = await fetch(new URL(route, url), { method: "POST", body: JSON.stringify(body) });
  return await response.json();
}

async function openWorker(url, { firstDeck }) {
  const sessions = sessionsFor("worker");
  const { matchId } = await post(url, "/matches", { sessionId: sessions[0], hostName: "Ada" });
  const request = (seat, body) =>
    post(url, `/matches/${matchId}/requests`, {
      sessionId: sessions[seat],
      id: newKey(),
      request: body,
    });
  await request(1, { type: "JOIN", playerName: "Sam" });
  const started = await request(0, {
    type: "START_MATCH",
    expectedVersion: 0,
    deterministicStart: { roundSeed: { drawPile: firstDeck } },
  });
  if (!started.accepted) throw new Error(JSON.stringify(started));
  return attachWorker(url, { matchId, sessions });
}

async function attachWorker(url, { matchId, sessions }) {
  const players = sessions.map(() => new Player());
  const connections = players.map((player, seat) => {
    const connection = new MatchConnection(url, matchId, sessions[seat]);
    connection.subscribe(() => {
      const { snapshot } = connection.getView();
      if (snapshot && snapshot !== player.snapshot) player.show(snapshot);
    });
    /* oxlint-disable landmines/no-test-doubles -- still the real socket, which only notes the time of each frame. */
    globalThis.WebSocket = tappedSocket(player.frames);
    connection.connect();
    globalThis.WebSocket = RealWebSocket;
    /* oxlint-enable landmines/no-test-doubles */
    return connection;
  });
  await Promise.all(players.map((player) => player.sees(1)));
  return {
    match: { matchId, sessions },
    players,
    async send(seat, command) {
      const { deterministicStart, target, action, type } = command;
      const reply = await connections[seat].request({
        type,
        expectedVersion: players[seat].snapshot.version,
        ...(deterministicStart ? { deterministicStart } : {}),
        ...(action ? { action } : {}),
        ...(target === undefined ? {} : { targetPlayerId: targetId(players[seat], target) }),
      });
      if (reply._tag !== "Success") throw new Error(JSON.stringify(reply));
    },
    close: async () => connections.forEach((connection) => connection.disconnect()),
  };
}

export const BACKENDS = {
  convex: { open: openConvex, attach: attachConvex },
  worker: { open: openWorker, attach: attachWorker },
};
