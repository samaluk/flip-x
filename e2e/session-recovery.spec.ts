import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { createLobbyAsHost, getLobbyCode, matchSetupForm } from "./helpers/match";

const sessionKey = "flip-x.anonymous-session-id";

function recordTraffic(page: Page) {
  const traffic: string[] = [];
  page.on("websocket", (socket) => {
    if (!socket.url().endsWith("/socket")) return;
    traffic.push("socket");
    socket.on("framesent", ({ payload }) => {
      if (String(payload).includes('"hello"')) traffic.push("hello");
    });
  });
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/(matches|lobbies)(\/|$)/.test(request.url()))
      traffic.push(request.url());
  });
  return traffic;
}

test("a full storage quota blocks lobby traffic until retry and preserves the draft", async ({
  isolated,
}) => {
  const host = await (await isolated.create()).newPage();
  await createLobbyAsHost(host, "Kit");
  const code = await getLobbyCode(host);
  const page = await (await isolated.create()).newPage();
  await page.addInitScript(() => {
    // Chromium counts the key and value against a 5 Mi UTF-16 unit limit.
    if (!localStorage.getItem("flip-x.anonymous-session-id"))
      localStorage.setItem("fill", "★".repeat(5 * 1024 * 1024 - 4));
  });
  const traffic = recordTraffic(page);
  await page.goto(`/?code=${code}`);
  const form = matchSetupForm(page);
  const retry = form.getByRole("button", { name: "Try again" });
  await expect(form.getByRole("alert")).toContainText("Allow site storage");
  await form.locator("#playerName").fill("Val");
  const join = form.getByRole("button", { name: "Join Game" });
  await expect(join).toBeDisabled();
  await retry.click();
  await expect(retry).toBeVisible();
  expect(traffic).toEqual([]);
  await page.evaluate(() => localStorage.removeItem("fill"));
  await retry.click();
  await expect(form.locator("#playerName")).toHaveValue("Val");
  await join.click();
  await expect(page.getByText("You are playing as Val")).toBeVisible();
  const session = await page.evaluate((key) => localStorage.getItem(key), sessionKey);
  expect(session).toBeTruthy();
  await page.reload();
  await expect(page.getByText("You are playing as Val")).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), sessionKey)).toBe(session);
});

for (const locale of ["en", "es"]) {
  test(`a blocked game clears the switcher and restores the same seat by keyboard (${locale})`, async ({
    page,
    context,
  }) => {
    const id = await createLobbyAsHost(page, "Kit");
    await getLobbyCode(page);
    const stored = await page.evaluate((key) => localStorage.getItem(key), sessionKey);
    if (!stored) throw new Error("Missing host session");
    await context.addCookies([{ name: "NEXT_LOCALE", value: locale, url: page.url() }]);
    await page.evaluate((key) => localStorage.setItem(key, "x".repeat(129)), sessionKey);
    const traffic = recordTraffic(page);
    await page.goto(`/game/${id}`);
    const spanish = locale === "es";
    const title = page.getByText(
      spanish ? "Tu sesión de jugador no está disponible" : "Your player session is unavailable",
      { exact: true },
    );
    await expect(title).toBeVisible();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: spanish ? "Permite el almacenamiento" : "Allow site storage" }),
    ).toBeVisible();
    const switcher = page.getByRole("group", { name: spanish ? "Idioma" : "Language" });
    for (const width of [320, 375, 390]) {
      await page.setViewportSize({ width, height: 812 });
      const bottom = await switcher.evaluate((node) => node.getBoundingClientRect().bottom);
      const { top, overflow } = await title.evaluate((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return {
          top: range.getBoundingClientRect().top,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect.soft(top, `title at ${width}px`).toBeGreaterThanOrEqual(bottom);
      expect.soft(overflow, `overflow at ${width}px`).toBeLessThanOrEqual(0);
    }
    expect(traffic).toEqual([]);
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [sessionKey, stored]);
    await page.getByRole("button", { name: spanish ? "Reintentar" : "Try again" }).press("Enter");
    await expect(
      page.getByText(spanish ? "Juegas como Kit" : "You are playing as Kit"),
    ).toBeVisible();
    expect(await page.evaluate((key) => localStorage.getItem(key), sessionKey)).toBe(stored);
    // Strict Mode detaches and remounts the socket effect in development.
    expect(traffic.filter((item) => item !== "socket")).toEqual(["hello"]);
  });
}
