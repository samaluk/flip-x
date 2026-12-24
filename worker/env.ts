export type Env = {
  MATCH_ROOMS: DurableObjectNamespace;
  LOBBY_CODES: DurableObjectNamespace;
  SESSION_LIMITS: DurableObjectNamespace;
  /** "true" only on local and test Workers: lets a client choose the deck. */
  ALLOW_STACKED_DECKS?: string;
  /** Set only while moving matches from Convex. Without it there is no import endpoint. */
  IMPORT_TOKEN?: string;
  POSTHOG_PROJECT_TOKEN?: string;
  POSTHOG_HOST?: string;
};
