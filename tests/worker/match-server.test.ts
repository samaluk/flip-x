import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import type { MatchRequest } from "@/game/protocol/match-protocol";
import { stackedDeck } from "@/tests/builders/cards";
import { MatchTable, sessionOf } from "@/tests/builders/match-table";

import { type CreatedMatch, type Answer, Workerd } from "./workerd";

let server: Workerd;

beforeAll(async () => {
  server = await Workerd.start({ IMPORT_TOKEN: "secret" });
}, 60_000);
afterAll(() => server.stop());

const host = sessionOf("Host");
const guest = sessionOf("Guest");

const send = (matchId: string, sessionId: string, request: MatchRequest, id?: string) =>
  server.send(matchId, sessionId, request, id);

async function openMatch(hostSession = host): Promise<CreatedMatch> {
  const match = await server.createMatch(hostSession, "Host");
  await send(match.matchId, guest, { type: "JOIN", playerName: "Guest" });
  return match;
}

async function startMatch() {
  const match = await openMatch();
  await send(match.matchId, host, {
    type: "START_MATCH",
    expectedVersion: 0,
    deterministicStart: { roundSeed: { drawPile: stackedDeck([1, 7, 4, 5, 6]) } },
  });
  return match;
}

type Frame = { type: string; snapshot?: MatchSnapshot | null };

/** A bare socket, for what the shipped client would never send. */
async function connect(matchId: string) {
  const url = new URL(`/matches/${matchId}/socket`, server.url);
  url.protocol = "ws:";
  const socket = new WebSocket(url);
  const frames: Frame[] = [];
  let closeCode = 0;
  let wasClean = false;
  socket.addEventListener("message", ({ data }) => frames.push(JSON.parse(String(data))));
  socket.addEventListener("close", (event) => {
    closeCode = event.code;
    wasClean = event.wasClean;
  });
  await new Promise((resolve) => socket.addEventListener("open", resolve));
  return {
    socket,
    frames,
    closeCode: () => closeCode,
    wasClean: () => wasClean,
    send: (frame: unknown) =>
      socket.send(typeof frame === "string" ? frame : JSON.stringify(frame)),
    snapshot: () => frames.findLast(({ type }) => type === "snapshot")?.snapshot,
  };
}

describe("match server on workerd", () => {
  it("finds a lobby by its code until the match is unknown", async () => {
    const { matchId, lobbyCode } = await openMatch();

    expect((await server.json(`/lobbies/${lobbyCode.toLowerCase()}`)).body).toEqual({
      matchId,
      lobbyCode,
      status: "setup",
      usedColorIds: ["cyan", "mint"],
    });
    expect((await server.json("/lobbies/toolong")).body).toBeNull();
    expect((await server.json("/lobbies/0000")).body).toBeNull();
    const rejected = await server.createMatch(host, " ");
    expect(rejected.outcome.rejected?._tag).toBe("InvalidHostName");
    expect((await server.json(`/lobbies/${rejected.lobbyCode}`)).body).toBeNull();
  });

  it("trims at the room boundary and replays a delivered Join before validating another name", async () => {
    const { matchId, lobbyCode } = await server.createMatch("locale-host", "  İΣ\ufeff");
    const padded = encodeURIComponent("\u00a0" + lobbyCode.toLowerCase() + " ");
    expect((await server.json(`/lobbies/${padded}`)).body).toMatchObject({ matchId, lobbyCode });

    const join = (playerName: string, id: string) =>
      send(matchId, "locale-guest", { type: "JOIN", playerName }, id);
    const duplicate = "i\u0307ς";
    expect(await join(" " + duplicate + " ", "try")).toMatchObject({
      rejected: { _tag: "NameAlreadyTaken", name: duplicate },
    });
    const accepted = { accepted: { version: 0 } };
    expect(await join("  🙂 Sam ", "try")).toEqual(accepted);
    expect(await join(" ", "try")).toEqual(accepted);
    expect(await join(" 🙂 SAM ", "return")).toEqual(accepted);
    expect(await join("  🙂 Sam ", "try")).toEqual(accepted);
    expect((await server.room(matchId)).match.players).toMatchObject([
      { displayName: "İΣ", seatIndex: 0, colorId: "cyan" },
      { displayName: "🙂 SAM", seatIndex: 1, colorId: "mint" },
    ]);
  });

  it("reserves each color once and keeps a returning player's seat in a full lobby", async () => {
    const { matchId, lobbyCode } = await server.createMatch("full-host", "Host");
    for (let i = 1; i < 20; i++) {
      expect(await send(matchId, `full-${i}`, { type: "JOIN", playerName: `Guest ${i}` })).toEqual({
        accepted: { version: 0 },
      });
    }
    const path = `/lobbies/${lobbyCode}`;
    const { body: lobby } = await server.json<{ usedColorIds: string[] }>(path);
    expect(new Set(lobby.usedColorIds).size).toBe(20);
    const before = (await server.room(matchId)).match.players;
    const denied = await send(matchId, "extra", { type: "JOIN", playerName: "Extra" });
    expect(denied.rejected?._tag).toBe("PlayerColorAlreadyTaken");
    expect((await server.post(path, { sessionId: "full-1" })).body).toEqual({
      ...lobby,
      usedColorIds: lobby.usedColorIds.filter((id) => id !== "mint"),
    });
    expect((await server.post(path, { sessionId: "" })).status).toBe(400);
    expect(
      await send(matchId, "full-1", { type: "JOIN", playerName: "Guest 1", playerColorId: "mint" }),
    ).toEqual({ accepted: { version: 0 } });
    expect(await send(matchId, "full-1", { type: "JOIN", playerName: "Guest 1" })).toEqual({
      accepted: { version: 0 },
    });
    expect((await server.room(matchId)).match.players).toEqual(before);
  });

  it("performs one of two moves that arrive together, and repeats a reply instead of a move", async () => {
    const { matchId } = await startMatch();
    const hit: MatchRequest = { type: "TAKE_TURN", expectedVersion: 1, action: "hit" };

    const outcomes = await Promise.all([
      send(matchId, host, hit, "first"),
      send(matchId, host, hit, "second"),
    ]);
    const accepted = outcomes.findIndex((outcome) => "accepted" in outcome);
    const winner = ["first", "second"][accepted]!;

    expect(outcomes[accepted]).toEqual({ accepted: { version: 2 } });
    expect(outcomes[1 - accepted]!.rejected).toMatchObject({
      _tag: "StaleGameState",
      expectedVersion: 1,
      actualVersion: 2,
    });
    expect(await send(matchId, host, hit, winner)).toEqual({ accepted: { version: 2 } });
    expect((await send(matchId, guest, hit, winner)).rejected?._tag).toBe("StaleGameState");
    expect((await server.room(matchId)).match.version).toBe(2);
  });

  it("forgets a reply after five minutes, and still never repeats the move", async () => {
    const { matchId } = await startMatch();
    const hit: MatchRequest = { type: "TAKE_TURN", expectedVersion: 1, action: "hit" };
    await send(matchId, host, hit, "slow");

    await server.advanceClock(5 * 60_000 - 1_000);
    expect(await send(matchId, host, hit, "slow")).toEqual({ accepted: { version: 2 } });
    await server.advanceClock(2_000);
    expect((await send(matchId, host, hit, "slow")).rejected?._tag).toBe("StaleGameState");
    expect((await server.room(matchId)).match.version).toBe(2);
  });

  it("shows every socket its own view, and closes one that breaks the protocol", async () => {
    const { matchId } = await startMatch();
    const [hostSocket, guestSocket, rude, hasty] = await Promise.all(
      [1, 2, 3, 4].map(() => connect(matchId)),
    );
    hostSocket!.send({ type: "hello", sessionId: host });
    guestSocket!.send({ type: "hello", sessionId: guest });
    rude!.send("not json");
    hasty!.send({ type: "ping" });

    await expect
      .poll(() => guestSocket!.snapshot()?.players.map(({ isOnline }) => isOnline))
      .toEqual([true, true]);
    await expect.poll(() => rude!.closeCode()).toBe(1007);
    await expect.poll(() => hasty!.closeCode()).toBe(1007);
    expect(hostSocket!.snapshot()).toMatchObject({ isHost: true, viewerPlayerId: `${matchId}:0` });
    expect(guestSocket!.snapshot()).toMatchObject({
      isHost: false,
      viewerPlayerId: `${matchId}:1`,
    });
    expect(JSON.stringify([hostSocket!.frames, guestSocket!.frames])).not.toMatch(
      /session-|drawPile/,
    );

    hostSocket!.socket.close(1000);
    await expect.poll(() => guestSocket!.snapshot()?.players[0]?.isOnline).toBe(false);
    await expect.poll(() => hostSocket!.closeCode()).toBe(1000);
    expect(hostSocket!.wasClean()).toBe(true);
    guestSocket!.socket.close();
    await expect.poll(() => guestSocket!.closeCode()).not.toBe(0);
    expect(guestSocket!.wasClean()).toBe(true);
  });

  it("shows a move to everyone else when one player's socket broke the protocol", async () => {
    const { matchId } = await startMatch();
    const [rude, watching] = await Promise.all([connect(matchId), connect(matchId)]);
    rude!.send({ type: "hello", sessionId: host });
    await expect.poll(() => rude!.snapshot()?.version).toBe(1);
    watching!.send({ type: "hello", sessionId: guest });
    rude!.send("not json");
    await send(matchId, host, { type: "TAKE_TURN", expectedVersion: 1, action: "hit" });

    await expect.poll(() => watching!.snapshot()?.version).toBe(2);
    await expect.poll(() => rude!.closeCode()).toBe(1007);
    watching!.socket.close();
  });

  it("only announces a player's departure when their last live socket closes", async () => {
    const { matchId } = await startMatch();
    const watching = await connect(matchId);
    watching.send({ type: "hello", sessionId: guest });
    await expect.poll(() => watching.snapshot()?.version).toBe(1);
    const first = await connect(matchId);
    first.send({ type: "hello", sessionId: host });
    await expect.poll(() => watching.snapshot()?.players[0]?.isOnline).toBe(true);
    const replacement = await connect(matchId);
    replacement.send({ type: "hello", sessionId: host });
    await expect.poll(() => replacement.snapshot()?.isHost).toBe(true);

    first.socket.close(1000);
    await expect.poll(first.closeCode).toBe(1000);
    replacement.socket.close(1000);
    await expect.poll(() => watching.snapshot()?.players[0]?.isOnline).toBe(false);

    expect(watching.frames.map(({ snapshot }) => snapshot?.players[0]?.isOnline)).toEqual([
      false,
      true,
      false,
    ]);
    watching.socket.close();
  });

  it("shows a silent player as online again after their next heartbeat", async () => {
    const { matchId } = await startMatch();
    const guestSocket = await connect(matchId);
    guestSocket.send({ type: "hello", sessionId: guest });
    await expect.poll(() => guestSocket.snapshot()?.players[1]?.isOnline).toBe(true);
    await server.advanceClock(26_000);
    const hostSocket = await connect(matchId);
    hostSocket.send({ type: "hello", sessionId: host });
    await expect.poll(() => hostSocket.snapshot()?.players[1]?.isOnline).toBe(false);

    guestSocket.send({ type: "ping" });

    await expect.poll(() => hostSocket.snapshot()?.players[1]?.isOnline).toBe(true);
    expect(guestSocket.snapshot()?.players[1]?.isOnline).toBe(true);
    hostSocket.socket.close();
    guestSocket.socket.close();
  });

  it("answers null for a match that does not exist", async () => {
    const socket = await connect("nowhere");
    socket.send({ type: "hello", sessionId: host });
    await expect.poll(() => socket.frames).toEqual([{ type: "snapshot", snapshot: null }]);
    socket.socket.close();
  });

  it("limits how often one session may join", async () => {
    const { matchId } = await openMatch();
    const join = { type: "JOIN", playerName: "Eager" } as const;
    const outcomes: Answer[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      outcomes.push(await send(matchId, "eager-session", join));
    }
    expect(outcomes.slice(0, 10).every((outcome) => "accepted" in outcome)).toBe(true);
    expect(outcomes[10]!.rejected?._tag).toBe("RateLimited");
  });

  it("repeats the reply to a join however often it is sent again", async () => {
    const { matchId } = await openMatch();
    const join = { type: "JOIN", playerName: "Patient" } as const;
    const first = await send(matchId, "patient-session", join, "same");
    for (let attempt = 0; attempt < 11; attempt += 1) {
      expect(await send(matchId, "patient-session", join, "same")).toEqual(first);
    }
  });

  it("accepts both copies of a player's last allowed join when they arrive together", async () => {
    const { matchId } = await openMatch();
    const visitors = Array.from({ length: 10 }, (_, index) => `hurried-${index}`);

    const copies = await Promise.all(
      visitors.map(async (session) => {
        const join = { type: "JOIN", playerName: session } as const;
        for (let attempt = 0; attempt < 9; attempt += 1) {
          await send(matchId, session, join);
        }
        return await Promise.all([1, 2].map(() => send(matchId, session, join, "last")));
      }),
    );

    expect(copies.flat().filter((outcome) => !("accepted" in outcome))).toEqual([]);
    const join = { type: "JOIN", playerName: visitors[0]! } as const;
    expect((await send(matchId, visitors[0]!, join)).rejected?._tag).toBe("RateLimited");
  });

  it("imports a match once, only with the token, and lets its players go on", async () => {
    const table = MatchTable.started(["Host", "Guest"], stackedDeck([1, 7, 4, 5, 6]));
    const match = { ...table.state, matchId: "from-convex", lobbyCode: "WXYZ" };
    const route = "/matches/from-convex/import";
    const token = { authorization: "Bearer secret" };

    expect((await server.post(route, match)).status).toBe(404);
    expect((await server.post(route, { ...match, version: "1" }, token)).status).toBe(400);
    expect((await server.post(route, match, token)).status).toBe(201);
    expect((await server.post(route, match, token)).status).toBe(409);

    expect((await server.json("/lobbies/WXYZ")).body).toMatchObject({ matchId: "from-convex" });
    const hit: MatchRequest = { type: "TAKE_TURN", expectedVersion: 1, action: "hit" };
    expect(await send("from-convex", host, hit)).toEqual({ accepted: { version: 2 } });

    const { lobbyCode } = await openMatch();
    const late = { ...match, matchId: "same-code", lobbyCode };
    const answer = await server.post("/matches/same-code/import", late, token);
    expect(answer).toMatchObject({ status: 201, body: { imported: true, hasLobbyCode: false } });
  });
});

describe("a production match server", () => {
  it("refuses stacked decks, hides the import endpoint and reports to PostHog without delaying play", async () => {
    const production = await Workerd.start({
      ALLOW_STACKED_DECKS: "",
      POSTHOG_PROJECT_TOKEN: "phc_test",
      POSTHOG_HOST: "http://posthog.test",
    });
    try {
      const { matchId } = await production.createMatch(host, "Host");
      await production.send(matchId, guest, { type: "JOIN", playerName: "Guest" });
      const drawPile = stackedDeck([1, 2, 3]);
      const stacked = await production.send(matchId, host, {
        type: "START_MATCH",
        expectedVersion: 0,
        deterministicStart: { roundSeed: { drawPile } },
      });

      expect(stacked.rejected?._tag).toBe("InvalidAction");
      const guessed = { authorization: "Bearer undefined" };
      const imported = await production.post(`/matches/${matchId}/import`, {}, guessed);
      expect(imported.status).toBe(404);
      expect((await production.outbound.at(0)).url).toBe("http://posthog.test/batch/");
      expect(JSON.parse((await production.outbound.at(1)).body)).toMatchObject({
        api_key: "phc_test",
        batch: [{ event: "match_joined", properties: { distinct_id: guest, seatIndex: 1 } }],
      });
    } finally {
      await production.stop();
    }
  }, 60_000);
});
