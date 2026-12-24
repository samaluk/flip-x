import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";

import { stackedDeck } from "@/tests/builders/cards";
import { checkPages, checkTable, shownVersions } from "@/tests/tear/invariants";
import { inspectTable, type Player, SharedTable, type TableAction } from "@/tests/tear/table";

type Table = Awaited<ReturnType<typeof SharedTable.open>>;

const DRAIN: TableAction = { do: "drain" };
const click = (player: Player, control: string): TableAction => ({ do: "click", player, control });

async function openTable(...setup: Parameters<typeof SharedTable.open>) {
  const table = await SharedTable.open(...setup);
  onTestFinished(() => table.close());
  return table;
}

async function play(table: Table, actions: TableAction[], expectedMessages: string[] = []) {
  for (const action of [...actions, DRAIN]) {
    const before = shownVersions(await inspectTable(table));
    await table.perform(action);
    const view = await inspectTable(table);
    checkTable(view, before);
    checkPages(view);
  }
  expect(table.errorMessages).toEqual(expectedMessages);
  return table.backend.commands.map(({ path, outcome }) => `${path} ${outcome}`);
}

describe("shared table", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends one command for a choice clicked twice before the reply", async () => {
    const table = await openTable(["Ada", "Sam"], stackedDeck([1, 2, "flip_three", 4, 5, 6, 7, 8]));

    const outcomes = await play(table, [
      click("Ada", "Hit for Ada"),
      DRAIN,
      click("Ada", "Select Sam as target"),
      click("Ada", "Select Sam as target"),
    ]);

    expect(outcomes).toEqual(["turns:takeTurn accepted", "turns:resolveAction accepted"]);
  });

  it("sends the current version when the same choice comes up twice in a row", async () => {
    const table = await openTable(
      ["Ada", "Sam", "Kim"],
      stackedDeck([1, 2, 3, "flip_three", "freeze", "freeze", 4, 5, 6, 7, 8]),
    );

    const outcomes = await play(
      table,
      [
        click("Ada", "Hit for Ada"),
        click("Ada", "Select Sam as target"),
        click("Sam", "Draw (3)"),
        click("Sam", "Draw (2)"),
        click("Sam", "Draw (1)"),
        click("Sam", "Select Ada as target"),
        click("Sam", "Select Kim as target"),
      ].flatMap((step) => [step, DRAIN]),
    );

    expect(outcomes.at(-1)).toBe("turns:resolveAction accepted");
    expect(table.sent.map(({ expectedVersion }) => expectedVersion)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("ignores a repeat click after the reply but before the new version is on screen", async () => {
    const table = await openTable(["Ada", "Sam"], stackedDeck([1, 2, 4, 5, 6, 7, 8]));

    const outcomes = await play(table, [
      click("Ada", "Stay for Ada"),
      DRAIN,
      click("Sam", "Stay for Sam"),
      DRAIN,
      click("Sam", "Start next round"),
      { do: "paint" },
      { do: "serve", player: "Sam" },
      { do: "deliver", player: "Sam" },
      { do: "deliver", player: "Sam" },
      click("Sam", "Start next round"),
    ]);

    expect(outcomes).toEqual([
      "turns:takeTurn accepted",
      "turns:takeTurn accepted",
      "rounds:startNextRound accepted",
    ]);
  });

  it("updates the slower player's table when both start the next round", async () => {
    const table = await openTable(["Ada", "Sam"], stackedDeck([1, 2, 4, 5, 6, 7, 8]));

    const outcomes = await play(
      table,
      [
        click("Ada", "Stay for Ada"),
        DRAIN,
        click("Sam", "Stay for Sam"),
        DRAIN,
        click("Ada", "Start next round"),
        click("Sam", "Start next round"),
        { do: "paint" },
        { do: "serve", player: "Ada" },
        { do: "serve", player: "Sam" },
        { do: "deliver", player: "Sam" },
        { do: "deliver", player: "Sam" },
        { do: "deliver", player: "Sam" },
        click("Sam", "Start next round"),
      ],
      ["The game changed, so your table was updated."],
    );

    expect(outcomes.slice(2)).toEqual([
      "rounds:startNextRound accepted",
      "rounds:startNextRound StaleGameState",
    ]);
    expect(table.screen("Sam").shown?.currentRoundNumber).toBe(2);
  });

  it("lets the host send only one lobby command at a time", async () => {
    const table = await openTable(["Ada", "Sam"], null);
    const extended = table.screen("Ada").controls.find((label) => label.startsWith("Extended"));

    const outcomes = await play(table, [
      click("Ada", String(extended)),
      click("Ada", "Start Game"),
      DRAIN,
      click("Ada", "Start Game"),
      click("Ada", String(extended)),
    ]);

    expect(outcomes).toEqual([
      "matches:updateMatchSettings accepted",
      "matches:startMatch accepted",
    ]);
  });

  it("advances once when the reply is lost and the command is delivered again", async () => {
    const table = await openTable(["Ada", "Sam"], stackedDeck([1, 2, 4, 5, 6, 7, 8]));

    await play(table, [
      click("Ada", "Hit for Ada"),
      { do: "serve", player: "Ada" },
      { do: "drop", player: "Ada" },
      { do: "redeliver", player: "Ada" },
      { do: "reconnect", player: "Ada" },
    ]);

    expect(table.backend.commands).toMatchObject([
      { outcome: "accepted", redelivered: false },
      { outcome: "accepted", redelivered: true },
    ]);
    expect((await table.truthFor("Sam")).version).toBe(2);
  });

  it("reconnects only the player whose network returns", async () => {
    const table = await openTable(["Ada", "Sam"], stackedDeck([1, 2, 4, 5, 6, 7, 8]));
    const online = async () => (await inspectTable(table)).seats.map(({ isOnline }) => isOnline);

    await table.perform({ do: "drop", player: "Ada" });
    await table.perform({ do: "drop", player: "Sam" });
    await table.perform({ do: "reconnect", player: "Ada" });

    expect(await online()).toEqual([true, false]);
  });

  it("notices a page that still shows old settings after the update arrives", async () => {
    const table = await openTable(["Ada", "Sam"], null);
    const guestPage = table.screen("Sam").page;
    const oldSettings = guestPage.querySelector("dl")?.innerHTML ?? "";
    const extended = table.screen("Ada").controls.find((label) => label.startsWith("Extended"));
    await play(table, [click("Ada", String(extended))]);

    guestPage.querySelector("dl")?.replaceChildren();
    guestPage.querySelector("dl")?.insertAdjacentHTML("beforeend", oldSettings);

    const stale = await inspectTable(table);
    expect(() => checkPages(stale)).toThrow("Sam sees");
  });
});
