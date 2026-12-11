import { DatabaseSchema as DatabaseSchema_ } from "@confect/server";

import idempotencyKeysTable from "./tables/idempotencyKeys";
import matchesTable from "./tables/matches";
import playerSessionsTable from "./tables/playerSessions";
import playersTable from "./tables/players";
import roundEventsTable from "./tables/roundEvents";
import roundPlayerStatesTable from "./tables/roundPlayerStates";
import roundsTable from "./tables/rounds";
import scoreBreakdownsTable from "./tables/scoreBreakdowns";

/**
 * Registry of all application table handles. Import its type when a service or
 * helper needs the full database model.
 *
 * **Gotchas**
 *
 * A value import loads every table module. In handlers, import individual handles
 * from `_generated/tables` instead.
 *
 * @category schemas
 */
const databaseSchema: DatabaseSchema_.DatabaseSchema<{
  readonly idempotencyKeys: typeof idempotencyKeysTable;
  readonly matches: typeof matchesTable;
  readonly playerSessions: typeof playerSessionsTable;
  readonly players: typeof playersTable;
  readonly roundEvents: typeof roundEventsTable;
  readonly roundPlayerStates: typeof roundPlayerStatesTable;
  readonly rounds: typeof roundsTable;
  readonly scoreBreakdowns: typeof scoreBreakdownsTable;
}> = DatabaseSchema_.make({
  idempotencyKeys: idempotencyKeysTable,
  matches: matchesTable,
  playerSessions: playerSessionsTable,
  players: playersTable,
  roundEvents: roundEventsTable,
  roundPlayerStates: roundPlayerStatesTable,
  rounds: roundsTable,
  scoreBreakdowns: scoreBreakdownsTable,
});

export default databaseSchema;
