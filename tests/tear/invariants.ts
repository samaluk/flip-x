import { assert, expect } from "@anomaly/tear/mbt";

import type { Command } from "./sync-backend";
import type { Player, TableView } from "./table";

export type ShownVersions = Partial<Record<Player, number>>;

export function shownVersions(view: TableView | null): ShownVersions {
  return Object.fromEntries((view?.seats ?? []).map((seat) => [seat.player, seat.shownVersion]));
}

const sameChoice = (left: Command) => (right: Command) =>
  left.player === right.player && left.expectedVersion === right.expectedVersion;

function checkScreens(view: TableView, before: ShownVersions) {
  for (const { player, shownVersion, expectedVersion } of view.sent) {
    assert(
      shownVersion === expectedVersion,
      "command-matches-screen",
      `${player} saw version ${shownVersion} but sent ${expectedVersion}`,
    );
  }
  for (const { player, shownVersion } of view.seats) {
    assert(shownVersion >= (before[player] ?? 0), "screen-never-rolls-back", player);
  }
  assert(view.ignoredClicks.length === 0, "settled-click-is-sent", view.ignoredClicks.join());
}

function checkAdvances(view: TableView, advances: Command[]) {
  assert(
    view.version === view.openingVersion + advances.length,
    "repeats-never-advance",
    `version ${view.version} after ${advances.length} accepted commands`,
  );
  assert(
    new Set(advances.map(({ expectedVersion }) => expectedVersion)).size === advances.length,
    "one-advance-per-version",
  );
}

function checkRejections(own: Command[], advances: Command[]) {
  const rejected = own.filter(({ outcome }) => outcome !== "accepted");
  for (const command of rejected) {
    assert(
      rejected.filter(sameChoice(command)).length === 1,
      "outdated-screen-sends-once",
      `${command.player} was told version ${command.expectedVersion} was outdated, then sent it again`,
    );
    assert(command.outcome === "StaleGameState", "only-stale-rejections", command.outcome);
    assert(
      !advances.some(sameChoice(command)),
      "repeat-click-not-rejected",
      `${command.player} repeated a choice the server had already accepted`,
    );
  }
}

function checkRedeliveries(view: TableView, own: Command[]) {
  for (const command of view.commands.filter((sent) => sent.redelivered && sent.isIdempotent)) {
    const first = own.find(sameChoice(command));
    assert(command.outcome === first?.outcome, "redelivery-repeats-reply", command.outcome);
  }
}

function checkSettled(view: TableView) {
  assert(
    view.seats.some(({ controls, isMatchOver }) => controls.length > 0 || isMatchOver),
    "settled-table-has-a-move",
  );
  for (const seat of view.seats) {
    assert(seat.shownMatchesServer, "settled-tables-converge", seat.player);
    assert(!seat.isUpdating, "settled-tables-are-idle", seat.player);
  }
}

export function checkTable(view: TableView, before: ShownVersions) {
  const own = view.commands.filter(({ redelivered }) => !redelivered);
  const advances = own.filter(({ advanced }) => advanced);
  checkScreens(view, before);
  checkAdvances(view, advances);
  checkRejections(own, advances);
  checkRedeliveries(view, own);
  if (view.isSettled) {
    checkSettled(view);
  }
}

export function checkCards(view: TableView) {
  for (const { drawnCards, shownCards } of view.seats) {
    expect(drawnCards, "drawn-cards-match-snapshot").toEqual(shownCards);
  }
}
