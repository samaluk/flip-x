import { GroupSpec as GroupSpec_, Spec } from "@confect/core";
import adminSpec from "../admin.spec";
import matchesSpec from "../matches.spec";
import migrationsSpec from "../migrations.spec";
import presenceSpec from "../presence.spec";
import roundsSpec from "../rounds.spec";
import settingsSpec from "../settings.spec";
import turnsSpec from "../turns.spec";

/**
 * Function contract for the application, assembled from its group specs. Use it
 * to inspect the complete function tree without loading handler implementations
 * or evaluating the functions' schema factories.
 *
 * @category models
 */
const spec: Spec.Spec<{
  readonly admin: GroupSpec_.NamedAt<typeof adminSpec, "admin">;
  readonly matches: GroupSpec_.NamedAt<typeof matchesSpec, "matches">;
  readonly migrations: GroupSpec_.NamedAt<typeof migrationsSpec, "migrations">;
  readonly presence: GroupSpec_.NamedAt<typeof presenceSpec, "presence">;
  readonly rounds: GroupSpec_.NamedAt<typeof roundsSpec, "rounds">;
  readonly settings: GroupSpec_.NamedAt<typeof settingsSpec, "settings">;
  readonly turns: GroupSpec_.NamedAt<typeof turnsSpec, "turns">;
}> = Spec.fromGroups({
  ["admin"]: adminSpec,
  ["matches"]: matchesSpec,
  ["migrations"]: migrationsSpec,
  ["presence"]: presenceSpec,
  ["rounds"]: roundsSpec,
  ["settings"]: settingsSpec,
  ["turns"]: turnsSpec,
}) as typeof spec;

export default spec;
