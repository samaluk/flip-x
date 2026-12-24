import * as Schema from "effect/Schema";

import type { Env } from "./env";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const LimitedAction = Schema.Literals(["createMatch", "joinMatch", "startMatch"]);
export type LimitedAction = (typeof LimitedAction)["Type"];

const LIMITS: Record<LimitedAction, { burst: number; refillMs: number }> = {
  createMatch: { burst: 30, refillMs: HOUR / 30 },
  joinMatch: { burst: 10, refillMs: HOUR / 30 },
  startMatch: { burst: 20, refillMs: MINUTE / 20 },
};

const Bucket = Schema.Struct({ tokens: Schema.Number, updatedAt: Schema.Number });
const Permission = Schema.Struct({ isAllowed: Schema.Boolean });
const decodeBucket = Schema.decodeUnknownSync(Bucket);
const decodePermission = Schema.decodeUnknownSync(Permission);
const decodeAction = Schema.decodeUnknownSync(LimitedAction);

/** One object per browser session, so its limits hold across matches. */
export class SessionLimits implements DurableObject {
  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const action = decodeAction(await request.text());
    const { burst, refillMs } = LIMITS[action];
    const now = Date.now();
    const stored = await this.state.storage.get(action);
    const bucket = stored === undefined ? { tokens: burst, updatedAt: now } : decodeBucket(stored);
    const tokens = Math.min(burst, bucket.tokens + (now - bucket.updatedAt) / refillMs);
    const isAllowed = tokens >= 1;
    if (isAllowed) {
      await this.state.storage.put(action, { tokens: tokens - 1, updatedAt: now });
    }
    return Response.json({ isAllowed });
  }
}

export async function isWithinLimit(env: Env, sessionId: string, action: LimitedAction) {
  const limits = env.SESSION_LIMITS.get(env.SESSION_LIMITS.idFromName(sessionId));
  const response = await limits.fetch("https://limits/", { method: "POST", body: action });
  return decodePermission(await response.json()).isAllowed;
}
