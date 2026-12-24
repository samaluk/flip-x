/* oxlint-disable landmines/no-test-doubles -- Only moves the clock, which workerd cannot. */
/** The shipped Worker for tests on real workerd, with a clock the test can move forward. */
import { MatchRoom as PlantedRoom } from "@/tests/tear/planted-worker";
import worker from "@/worker/index";
import type { Env } from "@/worker/env";

export { LobbyCode, SessionLimits } from "@/worker/index";

const CLOCK_PATH = /^\/test\/clock\/(\d+)$/;
const ROOM_PATH = /^\/test\/rooms\/(.+)$/;
const realNow = Date.now.bind(Date);
let aheadMs = 0;
Date.now = () => realNow() + aheadMs;

export class MatchRoom extends PlantedRoom {
  override async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    return ROOM_PATH.test(pathname) ? Response.json(await this.load()) : await super.fetch(request);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const [, ahead] = CLOCK_PATH.exec(pathname) ?? [];
    if (ahead) {
      aheadMs = Number(ahead);
      return Response.json({ aheadMs });
    }
    const [, matchId] = ROOM_PATH.exec(pathname) ?? [];
    return matchId
      ? await env.MATCH_ROOMS.get(env.MATCH_ROOMS.idFromName(matchId)).fetch(request)
      : await worker.fetch(request, env);
  },
};
