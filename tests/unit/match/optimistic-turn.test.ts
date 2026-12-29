import { expect, it } from "vite-plus/test";

import { MatchConnection } from "@/game/client/match-connection";
import type { MatchRequest } from "@/game/protocol/match-protocol";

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
    onScreen: null,
    isConnected: false,
    pending: [first, second],
  });
});
