import { expect, test } from "./fixtures";

import { expectGameInstantShell, holdResponse } from "./helpers/instant-navigation";
import {
  createLobbyAsHost,
  getLobbyCode,
  waitForEnabled,
  waitForHydratedHomeForm,
  waitForHydratedJoinByCodeForm,
} from "./helpers/match";

test.describe("instant navigation", () => {
  test("create new game shows the game table shell before lobby data loads", async ({
    page,
    instant,
  }) => {
    const hostName = `Host ${Date.now()}`;

    await page.goto("/");
    const form = await waitForHydratedHomeForm(page);
    const nameInput = form.locator("#playerName");
    await nameInput.fill(hostName);
    await expect(nameInput).toHaveValue(hostName);

    const createButton = form.getByRole("button", { name: /Create New Game/i });
    await waitForEnabled(createButton);

    const created = await holdResponse(page, /\/matches$/);
    await createButton.click();
    await created.arrived;

    await instant(page, async () => {
      created.release();
      await page.waitForURL(/\/game\/[^/?#]+/);
      await expectGameInstantShell(page);
      await expect(page.getByRole("status", { name: /lobby code/i })).toHaveCount(0);
    });

    await expect(page.getByRole("status", { name: /lobby code/i })).toBeVisible();
  });

  test("join by lobby code shows the game table shell before seat status loads", async ({
    isolated,
    instant,
  }) => {
    const suffix = `${Date.now()}`;
    const hostContext = await isolated.create();
    const guestContext = await isolated.create();

    const hostPage = await hostContext.newPage();
    const guestPage = await guestContext.newPage();

    await createLobbyAsHost(hostPage, `Host ${suffix}`);
    const lobbyCode = await getLobbyCode(hostPage);

    await guestPage.goto(`/?code=${lobbyCode}`, { waitUntil: "domcontentloaded" });
    const joinForm = await waitForHydratedJoinByCodeForm(guestPage, lobbyCode);
    const guestName = `Guest ${suffix}`;

    const nameInput = joinForm.locator("#playerName");
    await nameInput.fill(guestName);
    await expect(nameInput).toHaveValue(guestName);
    const guestColor = joinForm.getByRole("radio", { name: "Emerald" });
    await guestColor.click();

    const joinButton = joinForm.getByRole("button", { name: /Join Game/i });
    await waitForEnabled(joinButton);

    const joined = await holdResponse(guestPage, /\/matches\/[^/]+\/requests$/);
    await joinButton.click();
    await joined.arrived;

    await instant(guestPage, async () => {
      joined.release();
      await guestPage.waitForURL(/\/game\/[^/?#]+/);
      await expectGameInstantShell(guestPage);
      await expect(guestPage.getByText(`You are playing as ${guestName}`)).toHaveCount(0);
    });

    await expect(guestPage.getByText(`You are playing as ${guestName}`).first()).toBeVisible();
  });
});
