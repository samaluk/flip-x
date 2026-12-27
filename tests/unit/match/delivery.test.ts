import { expect, it } from "vite-plus/test";

import { claimCode, limitedAction, presence, reserve, spend } from "@/game/application/delivery";
import { readLobbyCode } from "@/game/logic/lobby-code";

it("keeps imported codes usable even when they contain letters the generator avoids", () => {
  expect(readLobbyCode("i0o1")).toEqual({ valid: true, normalized: "I0O1" });
  for (const code of ["AB C", "ÁBC", "ABCDE", "ſABC", "ß12"]) {
    expect(readLobbyCode(code)).toEqual({ valid: false, normalized: code });
  }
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

it("keeps code claims idempotent and never takes over another lobby", () => {
  expect(claimCode(null, "a")).toEqual({ claimed: true, write: true });
  expect(claimCode("a", "a")).toEqual({ claimed: true, write: false });
  expect(claimCode("b", "a")).toEqual({ claimed: false, write: false });
});

it("limits code collisions to ten claims and releases a reservation only on failed creation", () => {
  expect(reserve(false)).toMatchObject({ step: "limited", code: "" });
  let plan = reserve(true);
  for (let attempt = 1; attempt <= 10; attempt++) {
    expect(plan).toMatchObject({ step: "claim", attempt });
    expect(plan.code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    const created = reserve(true, plan);
    expect(created).toMatchObject({ step: "create", code: plan.code });
    expect(reserve(false, created)).toMatchObject({ step: "release", code: plan.code });
    expect(reserve(true, created)).toMatchObject({ step: "done", code: plan.code });
    plan = reserve(false, plan);
  }
  expect(plan).toMatchObject({ step: "unavailable", code: "" });
});
