import { PLAYER_COLOR_IDS } from "../shared/lib/player-colors";
import { expect, test } from "./fixtures";

import {
  clickStartGameWhenReady,
  createLobbyAsHost,
  findPageWithEnabledHitButton,
  getLobbyCode,
  hitControl,
  waitForEnabled,
  waitForHydratedJoinByCodeForm,
  withThreePlayerMatch,
} from "./helpers/match";

test.describe("gameplay", () => {
  test("create, join, start, and hit updates the table", async ({ isolated }) => {
    const suffix = `${Date.now()}`;

    await withThreePlayerMatch(
      isolated,
      {
        host: `Host ${suffix}`,
        guestA: `GuestA ${suffix}`,
        guestB: `GuestB ${suffix}`,
      },
      async ({ hostPage, guestAPage, guestBPage }) => {
        const pages = [hostPage, guestAPage, guestBPage];
        const activePage = await findPageWithEnabledHitButton(pages);
        await activePage.setViewportSize({ width: 390, height: 844 });

        const hit = hitControl(activePage);
        await expect(hit).toBeInViewport();
        // Check pointer access to the footer even when the test build has no SHA link.
        await activePage.getByRole("contentinfo").click({ trial: true });

        const cards = activePage.locator(".flip-x-card-shell");
        const beforeHitCardCount = await cards.count();

        await hit.click();

        await expect(async () => {
          expect(await cards.count()).toBeGreaterThan(beforeHitCardCount);
        }).toPass({ intervals: [200, 500, 1000] });
      },
    );
  });

  test("a padded invitation rejects a duplicate and keeps both players’ initials on reload", async ({
    isolated,
  }) => {
    const host = await (await isolated.create()).newPage();
    const guest = await (await isolated.create()).newPage();
    const id = await createLobbyAsHost(host, " İΣ Lee ");
    const code = await getLobbyCode(host);
    const padded = encodeURIComponent("\ufeff " + code.toLowerCase() + "\u00a0");
    await guest.goto(`/?code=${padded}`);
    const form = await waitForHydratedJoinByCodeForm(guest, code);
    const name = form.locator("#playerName");
    const join = form.getByRole("button", { name: "Join Game" });
    await name.fill(" i\u0307ς lee ");
    await join.click();
    await expect(guest.getByText("That name is already taken at this table.")).toBeVisible();
    await name.fill(" 🙂 Sam ");
    await join.click();
    await expect(guest).toHaveURL(new RegExp(`/game/${id}$`));
    await clickStartGameWhenReady(host);
    await expect(guest.getByText("🙂S", { exact: true })).toBeVisible();
    await guest.reload();
    await expect(guest.getByText("You are playing as 🙂 Sam")).toBeVisible();
    for (const page of [host, guest]) {
      await expect(page.getByText("🙂S", { exact: true })).toHaveClass(/bg-player-mint/);
      await expect(page.getByText("İL", { exact: true })).toHaveClass(/bg-player-cyan/);
    }
  });

  test("join-by-code flow claims the seat without prompting twice", async ({ isolated }) => {
    const suffix = `${Date.now()}`;
    const hostContext = await isolated.create();
    const guestContext = await isolated.create();

    const hostPage = await hostContext.newPage();
    const guestPage = await guestContext.newPage();

    await createLobbyAsHost(hostPage, `Host ${suffix}`);

    const lobbyCode = await getLobbyCode(hostPage);
    await hostContext.grantPermissions(["clipboard-write"]);
    await hostPage.getByRole("button", { name: "Copy", exact: true }).press("Enter");
    await expect(hostPage.getByRole("region", { name: "Notifications" })).toContainText(
      "Lobby code copied!",
    );

    const requests: string[] = [];
    guestPage.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/lobbies/") || pathname.endsWith("/requests"))
        requests.push(pathname);
    });
    await guestPage.goto("/?code=A%21BC", { waitUntil: "domcontentloaded" });
    const joinForm = await waitForHydratedJoinByCodeForm(guestPage, "A!BC");
    const guestName = `Guest ${suffix}`;
    const nameInput = joinForm.locator("#playerName");
    await nameInput.fill(guestName);
    await expect(nameInput).toHaveValue(guestName);

    const code = joinForm.locator("#joinCode");
    await expect(code).toHaveAccessibleDescription("Enter 4 characters using A–Z or 0–9.");
    const joinButton = joinForm.getByRole("button", { name: /Join Game/i });
    await expect(joinButton).toBeDisabled();
    await code.press("Enter");
    for (const invalid of ["ſABC", "AB12!"]) {
      await code.fill(invalid);
      await expect(code).toHaveValue(invalid);
      await expect(code).toHaveAccessibleDescription("Enter 4 characters using A–Z or 0–9.");
      await expect(joinButton).toBeDisabled();
    }
    expect(requests).toEqual([]);
    await code.selectText();
    await code.pressSequentially(lobbyCode.toLowerCase());
    await expect(code).toHaveAccessibleDescription("");
    await code.press("X");
    await expect(code).toHaveValue(`${lobbyCode}X`);
    await expect(joinButton).toBeDisabled();
    await code.press("Backspace");
    await expect(code).toHaveAccessibleDescription("");
    await nameInput.focus();
    await expect(joinForm.getByRole("radio", { name: "Cyan" })).toBeDisabled();
    const firstAvailableColor = joinForm.getByRole("radio", { name: "Mint" });
    await nameInput.press("Tab");
    await expect(firstAvailableColor).toBeFocused();
    await firstAvailableColor.press("ArrowRight");
    const guestColor = joinForm.getByRole("radio", { name: "Emerald" });
    await expect(guestColor).toBeFocused();
    await expect(guestColor).toHaveAttribute("aria-checked", "true");

    await waitForEnabled(joinButton);
    await joinButton.press("Enter");

    await guestPage.waitForURL(/\/game\/[^/?#]+/);
    await expect(guestPage.getByRole("heading", { name: /join the game/i })).not.toBeVisible();
    await expect(guestPage.getByText(`You are playing as Guest ${suffix}`).first()).toBeVisible();
  });
});

test("a fresh lookup can close the lobby before a join is sent", async ({ page }) => {
  const first = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/requests"))
      requests.push(request.postData() ?? "");
  });
  let lookups = 0;
  await page.route("**/lobbies/FULL", async (route) => {
    const preview = ++lookups === 1;
    if (preview) {
      first.resolve();
      await release.promise;
    }
    await route.fulfill({
      json: {
        lobbyCode: "FULL",
        matchId: "full-table",
        status: "setup",
        usedColorIds: preview ? [] : [...PLAYER_COLOR_IDS],
      },
    });
  });
  await page.goto("/?code=FULL");
  const form = await waitForHydratedJoinByCodeForm(page, "FULL");
  await first.promise;
  const code = form.locator("#joinCode");
  await form.locator("#playerName").fill("Alex");
  try {
    await code.press("Enter");
    await expect(form.getByText("All player colors are taken. This game is full.")).toBeVisible();
  } finally {
    release.resolve();
  }
  await code.press("Enter");
  await expect(form.getByRole("button", { name: "Join Game" })).toBeDisabled();
  expect(lookups).toBe(2);
  expect(requests).toEqual([]);
});
