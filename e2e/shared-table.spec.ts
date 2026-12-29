import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { controlReplies, replayJoinTwice, stackRounds } from "./helpers/delivery";
import {
  clickStartGameWhenReady,
  createLobbyAsHost,
  joinGameAsGuest,
  withTwoPlayerMatch,
} from "./helpers/match";

const winner = (page: Page) => page.locator('[data-slot="match-winner"]');

const staleError = (page: Page) => page.getByText("The game changed, so your table was updated.");

const visibleButton = (page: Page, name: RegExp) =>
  page.getByRole("button", { name }).filter({ visible: true }).first();

const tableOf = (page: Page) =>
  page.locator('[data-slot="game-latest-resolution"]').first().innerText();

async function playUntil(pages: Page[], goal: () => Promise<boolean>) {
  await expect(async () => {
    if (await goal()) {
      return;
    }
    for (const page of pages) {
      const move = visibleButton(page, /^(Select .+ as target|Draw \(|Stay for )/);
      if ((await move.count()) > 0 && (await move.isEnabled())) {
        await move.click();
      }
    }
    expect(await goal()).toBe(true);
  }).toPass({ timeout: 60_000, intervals: [200] });
}

test("two browsers agree through held, lost and repeated replies", async ({ isolated }) => {
  const suffix = `${Date.now()}`;
  const hostPage = await (await isolated.create()).newPage();
  const guestPage = await (await isolated.create()).newPage();
  const hostReplies = await controlReplies(hostPage);
  const matchId = await createLobbyAsHost(hostPage, `Host ${suffix}`);
  await joinGameAsGuest(guestPage, matchId, `Guest ${suffix}`);
  const start = hostPage.getByRole("button", { name: /^start game$/i });
  await expect(start).toBeEnabled();

  hostReplies.hold();
  await hostPage.getByRole("button", { name: /^Extended/ }).click();
  await expect.poll(hostReplies.heldCount).toBeGreaterThan(0);
  await expect(start).toBeDisabled();
  hostReplies.release();
  await clickStartGameWhenReady(hostPage);
  await expect(staleError(hostPage)).toHaveCount(0);

  const nextRound = visibleButton(hostPage, /^Start next round$/);
  await playUntil([hostPage, guestPage], async () => (await nextRound.count()) > 0);
  await expect.poll(() => tableOf(guestPage)).toBe(await tableOf(hostPage));

  hostReplies.hold();
  await nextRound.click();
  await nextRound.click();
  await expect.poll(hostReplies.heldCount).toBeGreaterThan(0);
  await hostReplies.loseHeldAndDisconnect();

  const round = /Round 2 of a race/;
  await expect(guestPage.getByText(round)).toBeVisible();
  await expect(hostPage.getByText(round)).toBeVisible();
  await expect(staleError(hostPage)).toHaveCount(0);
  await expect.poll(() => tableOf(guestPage)).toBe(await tableOf(hostPage));
});

test("the slower player's table updates itself when both start the next round", async ({
  isolated,
}) => {
  await withTwoPlayerMatch(
    isolated,
    { host: "Host", guest: "Guest" },
    async ({ hostPage, guestPage }) => {
      const hostNextRound = visibleButton(hostPage, /^Start next round$/);
      const guestNextRound = visibleButton(guestPage, /^Start next round$/);
      const guestReplies = await controlReplies(guestPage);
      await guestPage.reload();
      await playUntil([hostPage, guestPage], async () => (await hostNextRound.count()) > 0);
      await expect(guestNextRound).toBeVisible();

      guestReplies.hold();
      await hostNextRound.click();
      const round = /Round 2 of a race/;
      await expect(hostPage.getByText(round)).toBeVisible();
      await guestNextRound.click();
      guestReplies.release();

      await expect(guestPage.getByText(round)).toBeVisible();
      await expect(staleError(guestPage)).toBeVisible();
      await expect.poll(() => tableOf(guestPage)).toBe(await tableOf(hostPage));
    },
  );
});

test("both browsers play to the same winner and recover the final table on reload", async ({
  isolated,
}) => {
  const host = await (await isolated.create()).newPage();
  const guest = await (await isolated.create()).newPage();
  await stackRounds(host, [12, 7, "freeze"], [12, 11, "flip_three", 10, "freeze", 9, 8, 7, 6, 5]);
  const matchId = await createLobbyAsHost(host, "Kit");
  await joinGameAsGuest(guest, matchId, "Val");
  await clickStartGameWhenReady(host);

  await visibleButton(host, /^Hit for Kit$/).click();
  await visibleButton(host, /^Select Val as target$/).click();
  await expect(visibleButton(host, /^Hit for Kit$/)).toBeDisabled();
  await visibleButton(host, /^Stay for Kit$/).click();

  const hand = guest.getByRole("region", { name: "Your hand" }).locator(".flip-x-card-shell");
  for (const dealer of [guest, host, guest]) {
    await visibleButton(host, /^Start next round$/).click();
    await visibleButton(dealer, /^Hit for /).click();
    await visibleButton(dealer, /^Select Val as target$/).click();
    for (const count of [3, 2, 1]) {
      const draw = guest.getByRole("button", { name: `Draw (${count})` });
      await expect(draw).toBeEnabled();
      await expect(visibleButton(guest, /^Stay for Val$/)).toBeDisabled();
      await draw.click();
    }
    await visibleButton(guest, /^Select Kit as target$/).click();
    for (const cards of [4, 5, 6, 7]) {
      await expect(hand).toHaveCount(cards);
      await visibleButton(guest, /^Hit for Val$/).click();
    }
  }

  await expect(winner(host)).toBeVisible();
  await expect(winner(host)).toHaveText("Winner: Val");
  const final = await winner(host).innerText();
  await expect(winner(guest)).toHaveText(final);
  await expect(guest.getByText("You win the match with 222 points!")).toBeVisible();
  await guest.reload();
  await expect(winner(guest)).toHaveText(final);
  await expect(guest.getByText("You win the match with 222 points!")).toBeVisible();
  await expect(guest.getByText("You are playing as Val")).toBeVisible();
  await expect(guest.getByRole("button", { name: "Start next round" })).toHaveCount(0);
});

test("two lost join replies preserve both seats, colors and the opening turn", async ({
  isolated,
}) => {
  const host = await (await isolated.create()).newPage();
  const guest = await (await isolated.create()).newPage();
  await stackRounds(host, [12, 7, 5], [11, 9]);
  const replay = await replayJoinTwice(guest);
  const matchId = await createLobbyAsHost(host, "Kit");
  await joinGameAsGuest(guest, matchId, "Val");
  await expect.poll(replay.delivered).toBe(true);
  expect(replay.attempts).toHaveLength(3);
  expect(new Set(replay.attempts).size).toBe(1);
  expect(replay.seats.length).toBeGreaterThanOrEqual(3);
  expect(replay.seats[0]).toMatchObject([
    { displayName: "Kit", seatIndex: 0, colorId: "cyan" },
    { displayName: "Val", seatIndex: 1, colorId: "mint" },
  ]);
  for (const players of replay.seats) expect(players).toEqual(replay.seats[0]);
  await clickStartGameWhenReady(host);
  await expect(visibleButton(host, /^Hit for Kit$/)).toBeEnabled();
  await expect(visibleButton(guest, /^Hit for Kit$/)).toBeDisabled();
});
