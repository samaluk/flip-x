import { defineSchema as defineSchema_ } from "convex/server";
import { Table as Table_ } from "@confect/server";

import idempotencyKeysTable from "./tables/idempotencyKeys";
import matchesTable from "./tables/matches";
import playerSessionsTable from "./tables/playerSessions";
import playersTable from "./tables/players";
import roundEventsTable from "./tables/roundEvents";
import roundPlayerStatesTable from "./tables/roundPlayerStates";
import roundsTable from "./tables/rounds";
import scoreBreakdownsTable from "./tables/scoreBreakdowns";

/**
 * Convex schema containing the validators and indexes for every application table.
 * Use it for deployment or pass it to the test backend.
 *
 * **Gotchas**
 *
 * Importing this module constructs every table's deployment definition. Import
 * individual handles from `_generated/tables` in function implementations.
 *
 * @category schemas
 */
export default defineSchema_({
  idempotencyKeys: Table_.tableDefinition(idempotencyKeysTable),
  matches: Table_.tableDefinition(matchesTable),
  playerSessions: Table_.tableDefinition(playerSessionsTable),
  players: Table_.tableDefinition(playersTable),
  roundEvents: Table_.tableDefinition(roundEventsTable),
  roundPlayerStates: Table_.tableDefinition(roundPlayerStatesTable),
  rounds: Table_.tableDefinition(roundsTable),
  scoreBreakdowns: Table_.tableDefinition(scoreBreakdownsTable),
});
