import { expect, it } from "vite-plus/test";

import { MatchConnection } from "@/game/client/match-connection";
import { withOptimisticTurn } from "@/game/client/optimistic-turn";
import type { MatchRequest } from "@/game/protocol/match-protocol";
import { stackedDeck } from "@/tests/builders/cards";
import { MatchTable } from "@/tests/builders/match-table";

it("shows only the active player's own turn early, and only on the table it was made for", () => {
  const table = MatchTable.started(["Host", "Guest"], stackedDeck([1, 7, 4, 5, 6]));
  const hit: MatchRequest = table.turn("hit");
  const shownTo = (name: string, pending: MatchRequest[]) =>
    withOptimisticTurn({ snapshot: table.seenBy(name), isConnected: true, pending });

  expect(shownTo("Host", [hit])?.optimisticTurn).toEqual({ action: "hit", playerId: "match-1:0" });
  expect(shownTo("Host", [])?.optimisticTurn).toBeUndefined();
  expect(shownTo("Guest", [hit])?.optimisticTurn).toBeUndefined();

  table.send("Host", hit);
  expect(shownTo("Host", [hit])?.optimisticTurn).toBeUndefined();
  expect(
    withOptimisticTurn({ snapshot: undefined, isConnected: false, pending: [hit] }),
  ).toBeNull();
});

it("keeps commands queued before the socket opens, even when the page disconnects", () => {
  const client = new MatchConnection("http://localhost", "match-1", "session");
  const first = { type: "JOIN", playerName: "Guest" } as const;
  const second = { type: "START_MATCH", expectedVersion: 2 } as const;
  const seen: MatchRequest[][] = [];
  const unsubscribe = client.subscribe(() => seen.push([...client.getView().pending]));
  void client.request(first);
  void client.request(second);
  unsubscribe();
  client.disconnect();
  expect(seen).toEqual([[first], [first, second]]);
  expect(client.getView()).toEqual({
    snapshot: undefined,
    isConnected: false,
    pending: [first, second],
  });
});
