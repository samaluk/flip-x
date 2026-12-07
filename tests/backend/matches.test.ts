import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

import {
  asSessionId,
  commandMetadata,
  createTestClient,
  resetTestClient,
} from "./convex-test-helper";

describe("Convex preview smoke: matches", () => {
  let client = createTestClient();

  beforeEach(() => {
    client = createTestClient();
  });

  afterEach(async () => {
    await resetTestClient(client);
  });

  it("happy path: create, join, start, and get snapshot", async () => {
    const hostSession = asSessionId("session-host");
    const guestSession = asSessionId("session-guest");

    const created = await client.mutation(api.matches.createMatch, {
      hostName: "Host",
      sessionId: hostSession,
    });
    const matchId = created.matchId as Id<"matches">;

    await client.mutation(api.matches.joinMatch, {
      matchId,
      playerName: "Guest",
      sessionId: guestSession,
    });

    const started = await client.mutation(api.matches.startMatch, {
      matchId,
      sessionId: hostSession,
      ...commandMetadata(created.version),
    });

    expect(started.status).toBe("in_progress");
    expect(started.currentRoundNumber).toBe(1);
    expect(started.players).toHaveLength(2);
    expect(started.latestEvent).not.toBeNull();
  });
});
