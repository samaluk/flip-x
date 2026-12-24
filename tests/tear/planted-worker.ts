import type { MatchRequest } from "@/game/protocol/match-protocol";
import type { Env } from "@/worker/env";
import { MatchRoom as ShippedRoom } from "@/worker/match-room";

export { default, LobbyCode, SessionLimits } from "@/worker/index";

export type TestEnv = Env & { PLANTED_BUG: string; ANALYTICS_URL: string };

/** The shipped room, unless a trial plants the race that awaiting anything but storage would cause. */
export class MatchRoom extends ShippedRoom {
  constructor(
    state: DurableObjectState,
    private readonly testEnv: TestEnv,
  ) {
    super(state, testEnv);
  }

  protected override async perform(sessionId: string, id: string, request: MatchRequest) {
    if (this.testEnv.PLANTED_BUG !== "awaits-analytics-before-saving") {
      return await super.perform(sessionId, id, request);
    }
    const { outcome, next } = this.decide(await this.load(), sessionId, id, request);
    if (next) {
      await fetch(`${this.testEnv.ANALYTICS_URL}/capture`, { method: "POST", body: request.type });
      await this.save(next);
      this.broadcast(next);
    }
    return outcome;
  }
}
