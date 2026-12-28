import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { createLobbyAsHost, getLobbyCode, joinSeatForm, matchSetupForm } from "./helpers/match";

const sessionKey = "flip-x.anonymous-session-id";

function recordTraffic(page: Page) {
  const traffic: string[] = [];
  page.on("websocket", (socket) => {
    if (!socket.url().endsWith("/socket")) return;
    traffic.push("socket");
    socket.on("framesent", ({ payload }) => {
      if (String(payload).includes('"hello"')) traffic.push("hello");
      if (String(payload).includes('"JOIN"')) traffic.push("join");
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

async function interruptSession(page: Page) {
  const other = await page.context().newPage();
  await other.goto("/version.json");
  const original = await page.evaluate((key) => localStorage.getItem(key), sessionKey);
  if (!original) throw new Error("Missing guest session");
  await page.bringToFront();
  await page.evaluate((key) => localStorage.setItem(key, "x".repeat(129)), sessionKey);
  await other.evaluate(() => localStorage.setItem("unrelated", crypto.randomUUID()));
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await retry.press("Enter");
  await expect(retry).toBeVisible();
  return async (replace: boolean) => {
    await page.evaluate(
      ({ key, id, rotate }) => localStorage.setItem(key, rotate ? crypto.randomUUID() : id),
      { key: sessionKey, id: original, rotate: replace },
    );
    await retry.press("Enter");
  };
}

for (const scenario of ["same session", "invalid name", "different session"]) {
  test(`guest draft on retry with ${scenario}`, async ({ isolated }) => {
    const host = await (await isolated.create()).newPage();
    const id = await createLobbyAsHost(host, "Kit");
    const guest = await (await isolated.create()).newPage();
    const traffic = recordTraffic(guest);
    await guest.goto(`/game/${id}`);
    const form = joinSeatForm(guest);
    const field = form.getByRole("textbox");
    const draft = scenario === "invalid name" ? "  🙂ABCDEFGHIJKLMNOPQRS  " : "  🙂 Val  ";
    await field.fill(draft);
    traffic.length = 0;
    const resume = await interruptSession(guest);
    expect(traffic).toEqual([]);
    const changed = scenario === "different session";
    await resume(changed);
    await expect(field).toHaveValue(changed ? "" : draft);
    expect(traffic.filter((item) => item !== "socket")).toEqual(["hello"]);
    const savedName = () => guest.evaluate(() => localStorage.getItem("flip-x_player_name"));
    expect(await savedName()).toBeNull();
    const join = form.getByRole("button", { name: "Join Game" });
    if (scenario === "invalid name") {
      await join.click();
      await expect(guest.getByText("Name must be 20 characters or less.")).toBeVisible();
      await expect(field).toHaveValue(draft);
      expect(await savedName()).toBeNull();
    }
    if (scenario !== "same session") await field.fill("🙂 Val");
    await join.click();
    await expect(guest.getByText("You are playing as 🙂 Val")).toBeVisible();
    expect(traffic.filter((item) => item === "join")).toHaveLength(1);
  });
}
