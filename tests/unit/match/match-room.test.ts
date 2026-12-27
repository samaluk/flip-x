import { Effect, Result } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { createMatch, decideRequest, hasReply } from "@/game/application/match-room";
import { stackedDeck } from "@/tests/builders/cards";
import { MatchTable, sessionOf } from "@/tests/builders/match-table";

describe("lobby", () => {
  it("changes who can start without consuming a version when a second player joins", () => {
    const table = MatchTable.open("Host");
    const start = { type: "START_MATCH", expectedVersion: 0 } as const;
    const edit = {
      type: "UPDATE_SETTINGS",
      expectedVersion: 0,
      patch: { targetScore: 250 },
    } as const;
    expect(table.seenBy("Host").permissions).toMatchObject({
      startMatch: "InsufficientPlayers",
      updateSettings: null,
      join: null,
    });
    expect(table.rejection("Host", start)).toBe("InsufficientPlayers");
    expect(table.rejection("Host", edit)).toBeNull();

    table.send("Guest", { type: "JOIN", playerName: "Guest" });

    expect(table.seenBy("Host")).toMatchObject({
      viewerPlayerId: "match-1:0",
      version: 0,
      isHost: true,
    });
    expect(table.seenBy("Guest")).toMatchObject({
      viewerPlayerId: "match-1:1",
      version: 0,
      isHost: false,
    });
    expect(table.seenBy("Host").permissions).toMatchObject({
      startMatch: null,
      updateSettings: null,
    });
    expect(table.seenBy("Guest").permissions).toMatchObject({
      startMatch: "NotHost",
      updateSettings: "NotHost",
    });
    expect(table.seenBy("Observer").permissions).toMatchObject({
      startMatch: "PlayerNotJoined",
      updateSettings: "NotHost",
    });
    expect(table.rejection("Observer", start)).toBe("PlayerNotJoined");
    expect(table.rejection("Observer", edit)).toBe("NotHost");
    expect(table.rejection("Guest", start)).toBe("NotHost");
    expect(table.rejection("Guest", edit)).toBe("NotHost");
    expect(table.send("Host", start)).toMatchObject({ version: 1, status: "in_progress" });
  });

  it("opens with the host seated and lets a guest join in their color", () => {
    const table = MatchTable.open("Host");
    expect(table.seenBy("Host")).toMatchObject({
      status: "setup",
      version: 0,
      isHost: true,
      lobbyCode: "ABCD",
      players: [{ displayName: "Host", colorId: "cyan" }],
    });

    const joined = table.send("Guest", {
      type: "JOIN",
      playerName: " Guest ",
      playerColorId: "rose",
    });

    expect(joined.players[1]).toMatchObject({ displayName: "Guest", colorId: "rose" });
    expect(joined.viewerPlayerId).toBe(joined.players[1]!.playerId);
    expect(joined).toMatchObject({ isHost: false, version: 0 });
    expect(table.seenBy("Stranger").viewerPlayerId).toBeNull();
  });

  it("rejects names and colors that are taken or invalid", () => {
    const table = MatchTable.open("Host", "Guest");
    const join = (playerName: string, playerColorId?: string) =>
      table.rejection("Third", {
        type: "JOIN",
        playerName,
        ...(playerColorId ? { playerColorId } : {}),
      });

    expect(join("guest")).toBe("NameAlreadyTaken");
    expect(join("Third", "cyan")).toBe("PlayerColorAlreadyTaken");
    expect(join("Third", "plaid")).toBe("InvalidPlayerColor");
    expect(join("  ")).toBe("InvalidPlayerName");
    expect(join("x".repeat(21))).toBe("InvalidPlayerName");
    const hostless = { matchId: "m", lobbyCode: "ABCD", sessionId: "s", hostName: " " };
    const created = Effect.runSync(Effect.result(createMatch(hostless)));
    expect(Result.isFailure(created) && created.failure._tag).toBe("InvalidHostName");
  });

  it("keeps a returning player's seat when they change their name and color", () => {
    const table = MatchTable.open("Host", "Guest");

    const renamed = table.send("Guest", {
      type: "JOIN",
      playerName: "Renamed",
      playerColorId: "amber",
    });

    const returning = table.send("Guest", { type: "JOIN", playerName: "Renamed" });
    expect(returning.players).toEqual(renamed.players);
    expect(renamed.players).toHaveLength(2);
    expect(renamed.players[1]).toMatchObject({ displayName: "Renamed", colorId: "amber" });
  });

  it("lets only the host change settings, at the current version, before the start", () => {
    const table = MatchTable.open("Host", "Guest");
    const update = (
      expectedVersion: number,
      patch: { targetScore?: number; maxNumberCardValue?: number },
    ) => ({ type: "UPDATE_SETTINGS", expectedVersion, patch }) as const;

    expect(table.rejection("Guest", update(0, { targetScore: 250 }))).toBe("NotHost");
    expect(table.rejection("Host", update(1, { targetScore: 250 }))).toBe("StaleGameState");
    expect(table.rejection("Host", update(0, { maxNumberCardValue: 13 }))).toBe(
      "InvalidGameSettings",
    );
    expect(table.send("Host", update(0, { targetScore: 200 })).version).toBe(0);

    table.send("Host", update(0, { targetScore: 250, maxNumberCardValue: 14 }));
    expect(table.seenBy("Guest")).toMatchObject({
      version: 1,
      targetScore: 250,
      settings: { maxNumberCardValue: 14, modifierRange: { max: 12 } },
    });

    table.send("Host", { type: "START_MATCH", expectedVersion: 1 });
    expect(table.rejection("Host", update(2, { targetScore: 300 }))).toBe("InvalidMatchState");
  });
});

describe("game", () => {
  it("advances one version per move and rejects the wrong player or version", () => {
    const table = MatchTable.started(["Host", "Guest"], stackedDeck([1, 7, 4, 5, 6]));
    expect(table.seenBy("Host")).toMatchObject({ status: "in_progress", version: 1 });

    expect(table.rejection("Guest", table.turn("hit"))).toBe("InvalidTurn");
    expect(table.rejection("Stranger", table.turn("hit"))).toBe("PlayerNotJoined");
    expect(table.rejection("Host", { ...table.turn("hit"), expectedVersion: 0 })).toBe(
      "StaleGameState",
    );
    const hit = table.send("Host", table.turn("hit"));

    expect(hit).toMatchObject({ version: 2, latestEvent: { type: "number_drawn" } });
    expect(hit.players[0]!.numberCards.map(({ numberValue }) => numberValue)).toEqual([1, 4]);
  });

  it("resolves a pending action on the chosen target", () => {
    const table = MatchTable.started(
      ["Host", "Guest", "Third"],
      stackedDeck([1, 2, 3, "freeze", 5]),
    );
    const { pendingAction, players } = table.send("Host", table.turn("hit"));
    expect(table.seenBy("Host").permissions).toMatchObject({
      resolveAction: null,
      targets: pendingAction?.eligibleTargetIds,
      hit: "InvalidTurn",
    });
    expect(table.seenBy("Guest").permissions).toMatchObject({
      resolveAction: "InvalidAction",
      targets: [],
    });
    expect(pendingAction?.actionKind).toBe("freeze");

    const resolved = table.send("Host", {
      type: "RESOLVE_ACTION",
      expectedVersion: table.version,
      targetPlayerId: players[2]!.playerId,
    });

    expect(resolved).toMatchObject({
      pendingAction: null,
      latestEvent: { type: "freeze_applied", playerNames: "Host → Third" },
    });
    expect(resolved.players[2]!.roundStatus).toBe("frozen");
  });

  it("seats a late player as waiting until the next round", () => {
    const table = MatchTable.started(["Host", "Guest"]);

    const joined = table.send("Late", { type: "JOIN", playerName: "Late" });
    expect(joined.players[2]).toMatchObject({ displayName: "Late", roundStatus: "waiting" });

    table.finishRound();
    const next = table.send("Late", { type: "START_NEXT_ROUND", expectedVersion: table.version });
    expect(next).toMatchObject({ currentRoundNumber: 2, status: "in_progress" });
    expect(table.state.hands).toHaveLength(3);
  });

  it("carries totals over, records each round and names one winner", () => {
    const table = MatchTable.started(["Host", "Guest"]);
    table.state = { ...table.state, targetScore: 1 };
    while (table.state.status !== "completed") {
      if (table.state.round?.phase === "completed") {
        table.send("Host", { type: "START_NEXT_ROUND", expectedVersion: table.version });
      }
      table.finishRound();
    }

    const final = table.seenBy("Guest");
    const winner = final.players.find(({ playerId }) => playerId === final.winnerPlayerId)!;
    expect(final.activePlayerId).toBeNull();
    expect(winner.totalScore).toBe(Math.max(...final.players.map(({ totalScore }) => totalScore)));
    expect(final.roundHistory.at(-1)!.scores.map(({ totalScore }) => totalScore)).toEqual(
      final.players.map(({ totalScore }) => totalScore),
    );
    expect(table.rejection("New", { type: "JOIN", playerName: "New" })).toBe("MatchNotFound");
  });

  it("shows each player the table without the draw pile or anyone's session", () => {
    const table = MatchTable.started(["Host", "Guest"], stackedDeck([1, 7, "flip_three", 5, 6]));

    const seen = JSON.stringify([
      table.seenBy("Host"),
      table.seenBy("Guest"),
      table.seenBy("Nobody"),
    ]);

    expect(seen).not.toContain(sessionOf("Host"));
    expect(seen).not.toContain(sessionOf("Guest"));
    expect(seen).not.toContain("card-2");
  });
});

it("honors stored replies at upgrade and expires them at the exact deadline", () => {
  const table = MatchTable.open("Host", "Guest");
  const sessionId = sessionOf("Host");
  const reply = { sessionId, id: "before-upgrade", version: 0, expiresAt: 300000 };
  const room = { match: table.state, replies: [reply] };
  const request = {
    type: "UPDATE_SETTINGS",
    expectedVersion: 0,
    patch: { targetScore: 250 },
  } as const;
  const retry = (now: number) =>
    decideRequest(room, sessionId, request, { id: reply.id, now, allowStacked: false });
  expect(hasReply(room, sessionId, reply.id, 299999)).toBe(true);
  expect(hasReply(room, sessionOf("Guest"), reply.id, 299999)).toBe(false);
  expect(retry(299999)).toEqual({ outcome: { accepted: { version: 0 } } });
  expect(hasReply(room, sessionId, reply.id, 300000)).toBe(false);
  expect(retry(300000)).toMatchObject({
    outcome: { accepted: { version: 1 } },
    next: { match: { targetScore: 250 }, replies: [{ ...reply, version: 1, expiresAt: 600000 }] },
  });
});

it("uses browser name length and case rules for international names", () => {
  const table = MatchTable.open("Álex");
  const join = (playerName: string) => table.rejection("Guest", { type: "JOIN", playerName });
  expect(join("  áLEX ")).toBe("NameAlreadyTaken");
  expect(join("🤿".repeat(10))).toBeNull();
  expect(join("🤿".repeat(10) + "!")).toBe("InvalidPlayerName");
});
