import { isDeepStrictEqual } from "node:util";

import { assert } from "@anomaly/tear/mbt";

import { HEARTBEAT_MS, PRESENCE_TIMEOUT_MS } from "@/game/protocol/match-protocol";

import type { RoomView } from "./hosts";
import type { PlayerView, SentRequest } from "./player-page";
import { type PlayerName, sessionOf } from "./table-steps";

/** Everything the checks read, whichever runtime the table runs on. */
export type TableView = {
  players: Partial<Record<PlayerName, PlayerView>>;
  room: NonNullable<RoomView>;
  /** Links whose messages are being held back, as `from>to`. */
  held: readonly string[];
  openingVersion: number;
  nowMs: number;
};

export type Remembered = {
  shown: Partial<Record<PlayerName, number>>;
  silentSince: Partial<Record<PlayerName, number>>;
  settledClick: { player: PlayerName; control: string; sentBefore: number } | null;
};

const seatsOf = (view: TableView) =>
  Object.entries(view.players).map(([name, page]) => ({
    name: name as PlayerName,
    page: page as PlayerView,
  }));

const isGameMove = ({ type }: SentRequest) => type !== "JOIN";
const advanced = (sent: SentRequest) =>
  sent.outcome === "accepted" && sent.version !== sent.expectedVersion;

/** Connected, drawn, and with nothing left to hear about its own requests. */
export const isAtRest = (page: PlayerView) =>
  page.isConnected &&
  !page.isPaintWaiting &&
  page.sent.every(({ outcome }) => outcome !== "pending");

export const isSettled = ({ players, held }: Pick<TableView, "players" | "held">) =>
  held.length === 0 && Object.values(players).every(isAtRest);

function checkScreen(name: PlayerName, page: PlayerView, shownBefore: number) {
  assert((page.snapshot?.version ?? 0) >= shownBefore, "screen-never-rolls-back", name);
  for (const { shownVersion, expectedVersion } of page.sent.filter(isGameMove)) {
    assert(
      shownVersion === expectedVersion,
      "command-matches-screen",
      `${name} saw version ${shownVersion} but sent ${expectedVersion}`,
    );
  }
  assert(
    page.staleRegion === null,
    "page-shows-current-snapshot",
    `${name} sees "${page.staleRegion?.shown}" instead of "${page.staleRegion?.expected}"`,
  );
}

function checkViewer(name: PlayerName, { snapshot }: PlayerView) {
  const viewer = snapshot?.players.find(({ playerId }) => playerId === snapshot.viewerPlayerId);
  assert(
    !snapshot || viewer?.displayName === name,
    "snapshot-belongs-to-its-player",
    `${name} was shown the table as ${viewer?.displayName}`,
  );
}

function checkSettledClick(view: TableView, click: Remembered["settledClick"]) {
  const sent = click && view.players[click.player]?.sent.length;
  assert(!click || sent === click.sentBefore + 1, "settled-click-is-sent", click?.control ?? "");
}

function checkAdvances(view: TableView) {
  const sent = seatsOf(view).flatMap(({ page }) => page.sent);
  const versions = sent.filter(advanced).map(({ version }) => version);
  assert(
    new Set(versions).size === versions.length,
    "one-command-per-version",
    `players were told versions ${versions.join()}`,
  );
  for (const { version, expectedVersion } of sent.filter(advanced)) {
    assert(version === expectedVersion + 1, "accepted-advances-once", `${version}`);
  }
  const unexplained = view.room.version - view.openingVersion - versions.length;
  const unanswered = sent.filter(({ outcome }) => outcome !== "accepted").length;
  assert(unexplained >= 0, "accepted-is-saved", `version ${view.room.version}`);
  assert(unexplained <= unanswered, "only-commands-advance", `version ${view.room.version}`);
}

function checkRejections(view: TableView) {
  for (const { name, page } of seatsOf(view)) {
    const rejected = page.sent.filter(({ outcome }) => !["pending", "accepted"].includes(outcome));
    for (const { outcome, expectedVersion } of rejected) {
      assert(outcome === "StaleGameState", "only-stale-rejections", outcome);
      assert(
        rejected.filter((other) => other.expectedVersion === expectedVersion).length === 1,
        "outdated-screen-sends-once",
        `${name} was told version ${expectedVersion} was outdated, then sent it again`,
      );
      const saved = view.room.replies.find(
        (reply) => reply.sessionId === sessionOf(name) && reply.version === expectedVersion + 1,
      );
      assert(
        !saved || saved.expiresAt <= view.nowMs,
        "retry-repeats-its-reply",
        `${name}'s move at version ${expectedVersion} was saved, then rejected`,
      );
    }
  }
}

function checkPresence(view: TableView, before: Remembered) {
  const longestSilence = PRESENCE_TIMEOUT_MS + HEARTBEAT_MS + 1_000;
  const observers = seatsOf(view).filter(
    ({ name, page }) =>
      page.isConnected && !page.isPaintWaiting && !view.held.some((link) => link.includes(name)),
  );
  for (const [silent, since] of Object.entries(before.silentSince)) {
    if (view.nowMs - since < longestSilence) {
      continue;
    }
    for (const { name, page } of observers) {
      const shown = page.snapshot?.players.find(({ displayName }) => displayName === silent);
      assert(name === silent || !shown?.isOnline, "silent-player-goes-offline", silent);
    }
  }
}

/** The first field the page shows differently from the stored match. */
function firstWrongField(shown: object | null, expected: unknown) {
  const [left, right] = [shown, expected].map((value): Record<string, unknown> =>
    JSON.parse(JSON.stringify(value ?? {})),
  ) as [Record<string, unknown>, Record<string, unknown>];
  const field = Object.keys({ ...left, ...right }).find(
    (key) => !isDeepStrictEqual(left[key], right[key]),
  );
  return field && `${field}: ${JSON.stringify(left[field])}, not ${JSON.stringify(right[field])}`;
}

function checkSettled(view: TableView) {
  const seats = seatsOf(view);
  for (const { name, page } of seats) {
    const wrong = firstWrongField(page.snapshot, view.room.truth[sessionOf(name)]);
    assert(!wrong, "settled-tables-converge", `${name} sees ${wrong}`);
    assert(!page.isUpdating, "settled-tables-are-idle", name);
  }
  assert(
    view.room.status === "completed" || seats.some(({ page }) => page.controls.length > 0),
    "settled-table-has-a-move",
  );
}

export function checkTable(view: TableView, before: Remembered) {
  for (const { name, page } of seatsOf(view)) {
    checkScreen(name, page, before.shown[name] ?? 0);
    checkViewer(name, page);
  }
  checkSettledClick(view, before.settledClick);
  checkAdvances(view);
  checkRejections(view);
  checkPresence(view, before);
  if (isSettled(view)) {
    checkSettled(view);
  }
}
