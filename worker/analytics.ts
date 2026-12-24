import type { AnalyticsEvent } from "../shared/analytics/types";
import type { Env } from "./env";

const DEFAULT_HOST = "https://us.i.posthog.com";

/** Reports events to PostHog. Playing never waits for it or fails with it. */
export async function reportEvents(env: Env, events: readonly AnalyticsEvent[]): Promise<void> {
  if (!env.POSTHOG_PROJECT_TOKEN || events.length === 0) {
    return;
  }
  const timestamp = new Date().toISOString();
  const batch = events.map(({ distinctId, event, properties }) => ({
    event,
    timestamp,
    properties: { ...properties, distinct_id: distinctId },
  }));
  try {
    await fetch(`${env.POSTHOG_HOST ?? DEFAULT_HOST}/batch/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ api_key: env.POSTHOG_PROJECT_TOKEN, batch }),
    });
  } catch (error) {
    console.warn("PostHog did not receive the match events", error);
  }
}
