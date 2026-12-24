import { Effect, Schema } from "effect";
import { expect, it } from "vite-plus/test";

import { performRequest, snapshotFor } from "@/game/application/match-room";
import { convertMatch, ConvexTables } from "@/scripts/convex-import/convert";
import { numberCard } from "@/tests/builders/cards";

const hand = (playerId: string, value: number, status: string) => ({
  _id: `hand-${playerId}`,
  roundId: "round-2",
  playerId,
  status,
  numberCards: [numberCard(`card-${value}`, value)],
  modifierCards: [],
  heldActionCards: [],
  receivedActionCards: [],
  roundScore: 0,
  pointsAtRisk: value,
  hasFlip7: false,
});
const round = (roundNumber: number, phase: string, activePlayerId?: string) => ({
  _id: `round-${roundNumber}`,
  matchId: "match",
  roundNumber,
  phase,
  dealerSeat: 0,
  ...(activePlayerId ? { activePlayerId } : {}),
  drawPile: [numberCard("next", 4)],
  discardPile: [],
  openingSeatIndex: 0,
  turnSeatIndex: 0,
  endedBy: "unknown",
  startedAt: 1,
});

/** Rows as `npx convex export` writes them, out of order and with fields the match doesn't keep. */
const EXPORT = {
  matches: [
    {
      _id: "match",
      _creationTime: 1,
      status: "in_progress",
      lobbyCode: "ABCD",
      hostPlayerId: "ada",
      targetScore: 200,
      currentRoundNumber: 2,
      dealerSeat: 0,
      version: 9,
      createdAt: 1,
      updatedAt: 2,
    },
  ],
  players: [
    {
      _id: "sam",
      matchId: "match",
      displayName: "Sam",
      seatIndex: 1,
      totalScore: 7,
      hasWon: false,
    },
    {
      _id: "ada",
      matchId: "match",
      displayName: "Ada",
      seatIndex: 0,
      totalScore: 5,
      hasWon: false,
    },
    {
      _id: "else",
      matchId: "other",
      displayName: "Eve",
      seatIndex: 0,
      totalScore: 0,
      hasWon: false,
    },
  ],
  playerSessions: [{ sessionId: "browser-ada", playerId: "ada" }],
  rounds: [round(2, "player_turns", "ada"), round(1, "completed")],
  roundPlayerStates: [hand("ada", 1, "active"), hand("sam", 2, "active")],
  roundEvents: [
    { roundId: "round-2", sequence: 2, eventType: "stay", actorPlayerId: "sam", payload: {} },
    { roundId: "round-2", sequence: 1, eventType: "flip7", actorPlayerId: "ada", payload: {} },
  ],
  scoreBreakdowns: [
    { roundId: "round-1", playerId: "ada", finalRoundScore: 5 },
    { roundId: "round-1", playerId: "sam", finalRoundScore: 7 },
  ],
};

it("carries a match in progress over, so its players can go on", () => {
  const tables = Schema.decodeUnknownSync(ConvexTables)(EXPORT);
  const match = convertMatch(tables, tables.matches[0]!);

  expect(snapshotFor(match, "browser-ada", new Set())).toMatchObject({
    matchId: "match",
    lobbyCode: "ABCD",
    version: 9,
    isHost: true,
    viewerPlayerId: "ada",
    activePlayerId: "ada",
    settings: { maxNumberCardValue: 12 },
    players: [
      { displayName: "Ada", totalScore: 5, pointsAtRisk: 1 },
      { displayName: "Sam", totalScore: 7, pointsAtRisk: 2 },
    ],
    latestEvent: { type: "stay", playerNames: "Sam" },
    roundHistory: [
      { roundNumber: 1, scores: [{ roundScore: 5 }, { roundScore: 7 }] },
      { roundNumber: 2, phase: "projected" },
    ],
  });
  const hit = { type: "TAKE_TURN", expectedVersion: 9, action: "hit" } as const;
  expect(Effect.runSync(performRequest(match, "browser-ada", hit)).version).toBe(10);
});

it("gives a seat without a session one that nobody can guess", () => {
  const tables = Schema.decodeUnknownSync(ConvexTables)(EXPORT);
  const sessions = [1, 2].map(() => convertMatch(tables, tables.matches[0]!).players[1]!.sessionId);

  expect(sessions[0]).toMatch(/^[\da-f-]{36}$/);
  expect(sessions[0]).not.toBe(sessions[1]);
});
