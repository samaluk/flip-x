import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";

import { stackedDeck } from "@/tests/builders/cards";
import { checkCards, checkTable, shownVersions } from "@/tests/tear/invariants";
import { inspectTable, type Player, SharedTable, type TableAction } from "@/tests/tear/table";

type Table = Awaited<ReturnType<typeof SharedTable.open>>;

const DRAIN: TableAction = { do: "drain" };
const click = (player: Player, control: string): TableAction => ({ do: "click", player, control });

async function openTable(...setup: Parameters<typeof SharedTable.open>) {
  const table = await SharedTable.open(...setup);
  onTestFinished(() => table.close());
  return table;
}

async function play(table: Table, actions: TableAction[]) {
  for (const action of [...actions, DRAIN]) {
    const before = shownVersions(await inspectTable(table));
    await table.perform(action);
    checkTable(await inspectTable(table), before);
  }
  checkCards(await inspectTable(table));
  expect(table.errorMessages).toEqual([]);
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
});
