import * as Schema from "effect/Schema";

import { LimitedAction, spend } from "../game/application/delivery";
import type { Env } from "./env";

const Permission = Schema.Struct({ isAllowed: Schema.Boolean });
const decodePermission = Schema.decodeUnknownSync(Permission);
const decodeAction = Schema.decodeUnknownSync(LimitedAction);

/** One object per browser session, so its limits hold across matches. */
export class SessionLimits implements DurableObject {
  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const action = decodeAction(await request.text());
    const stored = await this.state.storage.get(action);
    const next = spend(action, Date.now(), stored);
    const isAllowed = next !== null;
    if (isAllowed) await this.state.storage.put(action, next);
    return Response.json({ isAllowed });
  }
}

export async function isWithinLimit(env: Env, sessionId: string, action: LimitedAction) {
  const limits = env.SESSION_LIMITS.get(env.SESSION_LIMITS.idFromName(sessionId));
  const response = await limits.fetch("https://limits/", { method: "POST", body: action });
  return decodePermission(await response.json()).isAllowed;
}
