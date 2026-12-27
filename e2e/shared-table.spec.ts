import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { controlReplies } from "./helpers/delivery";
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
  await withTwoPlayerMatch(
    isolated,
    { host: "Kit", guest: "Val" },
    async ({ hostPage, guestPage }) => {
      await expect(async () => {
        for (const page of [hostPage, guestPage]) {
          if (await winner(page).isVisible()) break;
          const next = visibleButton(page, /^Start next round$/);
          if (await next.isVisible()) {
            if (page === hostPage) await next.click();
            continue;
          }
          const choice = visibleButton(page, /^(Select .+ as target|Draw \()/);
          if ((await choice.isVisible()) && (await choice.isEnabled())) {
            await choice.click();
            continue;
          }
          const cards = page
            .getByRole("region", { name: "Your hand" })
            .locator(".flip-x-card-shell");
          const action = visibleButton(
            page,
            (await cards.count()) >= 3 ? /^Stay for / : /^Hit for /,
          );
          if ((await action.isVisible()) && (await action.isEnabled())) await action.click();
        }
        expect(await winner(hostPage).isVisible()).toBe(true);
      }).toPass({ timeout: 135000, intervals: [100] });
      const final = await winner(hostPage).innerText();
      await expect(winner(guestPage)).toHaveText(final);
      await guestPage.reload();
      await expect(winner(guestPage)).toHaveText(final);
      await expect(guestPage.getByText("You are playing as Val")).toBeVisible();
      await expect(guestPage.getByRole("button", { name: "Start next round" })).toHaveCount(0);
    },
  );
});
