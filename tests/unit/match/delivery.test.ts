import { expect, it } from "vite-plus/test";

import { limitedAction, presence, spend, validLobbyCode } from "@/game/application/delivery";

it("keeps imported codes usable even when they contain letters the generator avoids", () => {
  expect(validLobbyCode("I0O1")).toBe(true);
  expect(validLobbyCode("AB C")).toBe(false);
  expect(validLobbyCode("ÁBC")).toBe(false);
  expect(validLobbyCode("ABCDE")).toBe(false);
});

it("preserves the session buckets and their fractional refill across restarts", () => {
  expect(limitedAction("JOIN")).toBe("joinMatch");
  expect(limitedAction("START_MATCH")).toBe("startMatch");
  expect(limitedAction("START_NEXT_ROUND")).toBeNull();
  expect(spend("createMatch", 0, undefined)).toEqual({ tokens: 29, updatedAt: 0 });
  expect(spend("startMatch", 0, undefined)).toEqual({ tokens: 19, updatedAt: 0 });
  expect(spend("joinMatch", 0, undefined)).toEqual({ tokens: 9, updatedAt: 0 });
  const bucket = { tokens: 0.5, updatedAt: 1000 };
  expect(spend("joinMatch", 60999, bucket)).toBeNull();
  expect(spend("joinMatch", 61000, bucket)).toEqual({ tokens: 0, updatedAt: 61000 });
  expect(spend("startMatch", 2500, bucket)).toEqual({ tokens: 0, updatedAt: 2500 });
});

it("drops only silent sockets at the timeout and sends the new presence to live tabs", () => {
  const host = { sessionId: "host", lastSeenAt: 25000 };
  const guest = { sessionId: "guest", lastSeenAt: 0 };
  const tabs = [host, guest, { ...guest, lastSeenAt: 1 }];
  expect(presence(tabs, 25000, "ping", 0, host)).toEqual({
    online: ["host", "guest"],
    recipients: [0, 2],
    silent: [1],
  });
  expect(presence([host, tabs[2]], 25000, "leave", undefined, guest).recipients).toEqual([]);
  expect(presence([host], 25000, "leave", undefined, guest).recipients).toEqual([0]);
});
