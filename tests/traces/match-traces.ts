import type { PlayerName, TableStep } from "@/tests/tear/table-steps";
import type { CardFace } from "@/tests/builders/cards";

import type { Outcome } from "./outcome";

/**
 * Minimized interleavings, as the steps Tear prints. Unlike a replay token, they stay valid when the
 * offered choices change. Every trace runs on Tear's emulated Workers and on real workerd.
 */
export type MatchTrace = {
  name: string;
  players: PlayerName[];
  /** Drawn after one opening card per seat (1, 2, …). Without cards the match stays in the lobby. */
  cards?: CardFace[];
  steps: TableStep[];
  expected: Outcome;
  /** Who a player's page shows as online once the step at this index is done. Checked on workerd. */
  online?: { after: number; seenBy: PlayerName; players: PlayerName[] }[];
  /** The planted bug this trace catches. The shipped room must pass it. */
  catches?: { bug: string; failure: string };
};

const STALE_MESSAGE = "The game changed, so your table was updated.";

const click = (player: PlayerName, control: string): TableStep => ({
  [player]: { do: "click", control },
});
const paint = (...players: PlayerName[]): TableStep[] =>
  players.map((player) => ({ [player]: { do: "paint" } }));
const comeBack = (player: PlayerName, event: "online" | "visibilitychange"): TableStep => ({
  [player]: { do: "return", event },
});
const hold = (link: string): TableStep => ({ env: { kind: "hold", link } });
const release = (link: string): TableStep => ({ env: { kind: "release", link } });
const cut = (player: PlayerName): TableStep => ({
  env: { kind: "cut", between: [player, "worker"] },
});
const wait = (ms: number): TableStep => ({ env: { kind: "advance", by: { ms } } });
const hibernate: TableStep = { worker: { kind: "reset-isolate", isolate: "MatchRoom" } };
const restart: TableStep = { env: { kind: "restart", host: "worker" } };
const answerAnalytics = (call: number, onceArrived?: number): TableStep => ({
  analytics: {
    ...(onceArrived === undefined ? {} : { onceArrived }),
    call: `analytics#${call}`,
    part: {
      kind: "respond",
      text: "HTTP/1.1 200 OK\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
    },
  },
});

const everyone = paint("ada", "sam");
const bothStay = [
  click("ada", "Stay for ada"),
  ...everyone,
  click("sam", "Stay for sam"),
  ...everyone,
];

export const MATCH_TRACES: MatchTrace[] = [
  {
    name: "sends one command for a choice clicked twice before the reply",
    players: ["ada", "sam"],
    cards: ["flip_three", 4, 5, 6],
    steps: [
      click("ada", "Hit for ada"),
      ...everyone,
      hold("worker>ada"),
      click("ada", "Select sam as target"),
      click("ada", "Select sam as target"),
      release("worker>ada"),
      ...everyone,
    ],
    expected: { version: 3, sent: { ada: ["TAKE_TURN accepted", "RESOLVE_ACTION accepted"] } },
  },
  {
    name: "sends the current version when the same choice comes up twice in a row",
    players: ["ada", "sam", "kim"],
    cards: ["flip_three", "freeze", "freeze", 4, 5, 6],
    steps: [
      click("ada", "Hit for ada"),
      click("ada", "Select sam as target"),
      click("sam", "Draw (3)"),
      click("sam", "Draw (2)"),
      click("sam", "Draw (1)"),
      click("sam", "Select ada as target"),
      click("sam", "Select kim as target"),
    ].flatMap((step) => [step, ...paint("ada", "sam", "kim")]),
    expected: {
      version: 8,
      sent: {
        ada: ["TAKE_TURN accepted", "RESOLVE_ACTION accepted"],
        sam: [
          "TAKE_TURN accepted",
          "TAKE_TURN accepted",
          "TAKE_TURN accepted",
          "RESOLVE_ACTION accepted",
          "RESOLVE_ACTION accepted",
        ],
      },
    },
  },
  {
    name: "ignores a repeat click after the reply but before the new version is on screen",
    players: ["ada", "sam"],
    cards: [],
    steps: [
      ...bothStay,
      click("sam", "Start next round"),
      click("sam", "Start next round"),
      ...everyone,
    ],
    expected: {
      version: 4,
      sent: {
        ada: ["TAKE_TURN accepted"],
        sam: ["TAKE_TURN accepted", "START_NEXT_ROUND accepted"],
      },
    },
  },
  {
    name: "updates the slower player's table when both start the next round",
    players: ["ada", "sam"],
    cards: [],
    steps: [
      ...bothStay,
      hold("worker>sam"),
      click("ada", "Start next round"),
      click("sam", "Start next round"),
      release("worker>sam"),
      ...everyone,
    ],
    expected: {
      version: 4,
      sent: {
        ada: ["TAKE_TURN accepted", "START_NEXT_ROUND accepted"],
        sam: ["TAKE_TURN accepted", "START_NEXT_ROUND StaleGameState"],
      },
      messages: [STALE_MESSAGE],
    },
  },
  {
    name: "lets the host send only one lobby command at a time",
    players: ["ada", "sam"],
    steps: [
      hold("worker>ada"),
      click("ada", "ExtendedBetter for 4-5 players. More cards and a slightly longer match."),
      click("ada", "Start Game"),
      release("worker>ada"),
      ...everyone,
      click("ada", "Start Game"),
      ...everyone,
    ],
    expected: { version: 2, sent: { ada: ["UPDATE_SETTINGS accepted", "START_MATCH accepted"] } },
  },
  {
    name: "advances once when the reply is lost after the move was saved",
    players: ["ada", "sam"],
    cards: [],
    steps: [
      hold("worker>ada"),
      click("ada", "Hit for ada"),
      cut("ada"),
      release("worker>ada"),
      wait(1_000),
      ...everyone,
      wait(1_000),
      ...everyone,
    ],
    expected: { version: 2, sent: { ada: ["TAKE_TURN accepted"] } },
  },
  {
    name: "catches up at once when the network or the player comes back, before any retry",
    players: ["ada", "sam"],
    cards: [],
    steps: [
      cut("sam"),
      click("ada", "Hit for ada"),
      ...everyone,
      comeBack("sam", "visibilitychange"),
      ...everyone,
      click("sam", "Hit for sam"),
      ...everyone,
      cut("ada"),
      ...everyone,
      comeBack("ada", "online"),
      ...everyone,
      click("ada", "Hit for ada"),
      ...everyone,
    ],
    expected: {
      version: 4,
      sent: { ada: ["TAKE_TURN accepted", "TAKE_TURN accepted"], sam: ["TAKE_TURN accepted"] },
    },
  },
  {
    name: "keeps a move made offline and sends it after reconnecting",
    players: ["ada", "sam"],
    cards: [],
    steps: [
      hold("ada>worker"),
      cut("ada"),
      ...everyone,
      click("ada", "Hit for ada"),
      wait(1_000),
      release("ada>worker"),
      wait(1_000),
      ...everyone,
      wait(1_000),
      ...everyone,
    ],
    expected: { version: 2, sent: { ada: ["TAKE_TURN accepted"] } },
  },
  {
    name: "never repeats a move whose reply was forgotten after five minutes",
    players: ["ada", "sam"],
    cards: [],
    steps: [
      hold("worker>ada"),
      click("ada", "Hit for ada"),
      hold("ada>worker"),
      cut("ada"),
      wait(5 * 60_000 + 1),
      release("worker>ada"),
      release("ada>worker"),
      wait(17_000),
      ...everyone,
      wait(17_000),
      ...everyone,
    ],
    expected: {
      version: 2,
      sent: { ada: ["TAKE_TURN StaleGameState"] },
      messages: [STALE_MESSAGE],
    },
  },
  {
    name: "plays on over the same sockets after hibernating",
    players: ["ada", "sam"],
    cards: [],
    steps: [
      hibernate,
      click("ada", "Hit for ada"),
      ...everyone,
      hibernate,
      click("sam", "Hit for sam"),
      ...everyone,
    ],
    expected: { version: 3, sent: { ada: ["TAKE_TURN accepted"], sam: ["TAKE_TURN accepted"] } },
  },
  {
    name: "resumes the match after the Worker restarts",
    players: ["ada", "sam"],
    cards: [],
    steps: [
      click("ada", "Hit for ada"),
      restart,
      wait(1_000),
      ...everyone,
      click("sam", "Hit for sam"),
      wait(1_000),
      ...everyone,
      wait(1_000),
      ...everyone,
    ],
    expected: { version: 3, sent: { ada: ["TAKE_TURN accepted"], sam: ["TAKE_TURN accepted"] } },
  },
  {
    name: "shows a silent player as offline to someone who reconnects",
    players: ["ada", "sam"],
    cards: [],
    steps: [
      hold("sam>worker"),
      hold("worker>ada"),
      wait(40_000),
      release("worker>ada"),
      wait(17_000),
      ...everyone,
      release("sam>worker"),
      wait(17_000),
      ...everyone,
      wait(17_000),
      ...everyone,
    ],
    online: [
      { after: 5, seenBy: "ada", players: ["ada"] },
      { after: 13, seenBy: "ada", players: ["ada", "sam"] },
    ],
    expected: { version: 1, sent: {} },
  },
  {
    name: "saves a move once when it is sent again while the first is still being handled",
    players: ["ada", "sam"],
    cards: [],
    catches: { bug: "awaits-analytics-before-saving", failure: "screen-never-rolls-back" },
    steps: [
      click("ada", "Hit for ada"),
      answerAnalytics(3),
      ...everyone,
      click("sam", "Hit for sam"),
      cut("sam"),
      ...everyone,
      wait(1_000),
      answerAnalytics(4, 5),
      ...everyone,
      click("ada", "Hit for ada"),
      answerAnalytics(6),
      answerAnalytics(5),
      ...everyone,
    ],
    expected: {
      version: 4,
      sent: { ada: ["TAKE_TURN accepted", "TAKE_TURN accepted"], sam: ["TAKE_TURN accepted"] },
    },
  },
];
