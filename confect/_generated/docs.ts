import type { Document } from "@confect/server";
import type schemaDefinition from "./schema";

/**
 * Decoded document from `idempotencyKeys`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type IdempotencyKeysDoc = Document.Document<typeof schemaDefinition, "idempotencyKeys">;
/**
 * Decoded document from `matches`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type MatchesDoc = Document.Document<typeof schemaDefinition, "matches">;
/**
 * Decoded document from `playerSessions`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type PlayerSessionsDoc = Document.Document<typeof schemaDefinition, "playerSessions">;
/**
 * Decoded document from `players`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type PlayersDoc = Document.Document<typeof schemaDefinition, "players">;
/**
 * Decoded document from `roundEvents`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type RoundEventsDoc = Document.Document<typeof schemaDefinition, "roundEvents">;
/**
 * Decoded document from `roundPlayerStates`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type RoundPlayerStatesDoc = Document.Document<typeof schemaDefinition, "roundPlayerStates">;
/**
 * Decoded document from `rounds`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type RoundsDoc = Document.Document<typeof schemaDefinition, "rounds">;
/**
 * Decoded document from `scoreBreakdowns`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type ScoreBreakdownsDoc = Document.Document<typeof schemaDefinition, "scoreBreakdowns">;

/**
 * Map from application table names to the decoded document types returned by the
 * database services. System tables are not included.
 *
 * @category models
 */
export interface Docs {
  idempotencyKeys: IdempotencyKeysDoc;
  matches: MatchesDoc;
  playerSessions: PlayerSessionsDoc;
  players: PlayersDoc;
  roundEvents: RoundEventsDoc;
  roundPlayerStates: RoundPlayerStatesDoc;
  rounds: RoundsDoc;
  scoreBreakdowns: ScoreBreakdownsDoc;
}
