import { describe, expect, it } from "vite-plus/test";

import { eventsAfter, matchCreatedEvent } from "@/game/application/match-analytics";
import type { MatchRequest } from "@/game/protocol/match-protocol";
import { stackedDeck } from "@/tests/builders/cards";
import { MatchTable, sessionOf } from "@/tests/builders/match-table";

function sendAndReport(table: MatchTable, name: string, request: MatchRequest) {
  const before = table.state;
  table.send(name, request);
  return eventsAfter(before, table.state, sessionOf(name), request);
}

describe("match analytics", () => {
  it("reports a match from its creation to the end of a round, without names", () => {
    const table = MatchTable.open("Alice");
    const [host] = table.state.players;
    const reported = [
      matchCreatedEvent(table.state, sessionOf("Alice")),
      ...sendAndReport(table, "Bob", { type: "JOIN", playerName: "Bob" }),
      ...sendAndReport(table, "Bob", { type: "JOIN", playerName: "Bobby" }),
      ...sendAndReport(table, "Alice", {
        type: "START_MATCH",
        expectedVersion: 0,
        deterministicStart: { roundSeed: { drawPile: stackedDeck([1, 2, 3, 4]) } },
      }),
      ...sendAndReport(table, "Alice", table.turn("stay")),
      ...sendAndReport(table, "Bob", table.turn("stay")),
    ];

    expect(reported.map(({ event }) => event)).toEqual([
      "match_created",
      "match_joined",
      "match_started",
      "turn_taken",
      "turn_taken",
      "round_completed",
    ]);
    expect(reported[0]).toMatchObject({
      distinctId: "session-Alice",
      properties: { playerId: host!.playerId, playerCount: 1, targetScore: 200 },
    });
    expect(reported[1]!.properties).toMatchObject({ seatIndex: 1, playerCount: 2 });
    expect(reported[3]!.properties).toMatchObject({
      command: "TAKE_TURN",
      action: "stay",
      roundNumber: 1,
      playerCount: 2,
      maxNumberCardValue: 12,
    });
    expect(JSON.stringify(reported.map(({ properties }) => properties))).not.toMatch(/Alice|Bob/);
  });
});
