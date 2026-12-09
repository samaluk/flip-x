/**
 * Names of the application's declared tables, excluding Convex system tables. Use
 * this list in test setup to supply table names without importing their schemas.
 *
 * @category constants
 */
export default ["idempotencyKeys", "matches", "playerSessions", "players", "roundEvents", "roundPlayerStates", "rounds", "scoreBreakdowns"] as const;
