import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  createLobbyAsHost,
  getLobbyCode,
  joinSeatForm,
  waitForHydratedHomeForm,
  waitForHydratedJoinByCodeForm,
} from "./helpers/match";

async function paste(page: Page, field: Locator, value: string) {
  await page.bringToFront();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate((name) => navigator.clipboard.writeText(name), value);
  await field.focus();
  await field.selectText();
  await field.press("ControlOrMeta+v");
  await expect(field).toHaveValue(value);
}

async function twice(button: Locator) {
  await button.evaluate((node) => {
    const form = node.closest("form");
    if (!form) throw new Error("Missing player form");
    form.requestSubmit();
    form.requestSubmit();
  });
}

for (const path of ["create", "code", "direct"]) {
  test(`${path} preserves pasted names and sends one corrected submission`, async ({
    isolated,
  }) => {
    const page = await (await isolated.create()).newPage();
    await page.addInitScript(() =>
      localStorage.setItem("flip-x_player_name", JSON.stringify("Kit")),
    );
    const sent: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && /\/(matches|requests)$/.test(request.url()))
        sent.push(request.postData() ?? "");
    });
    page.on("websocket", (socket) =>
      socket.on("framesent", ({ payload }) => {
        if (String(payload).includes('"JOIN"')) sent.push(String(payload));
      }),
    );
    const host = await (await isolated.create()).newPage();
    const id = await createLobbyAsHost(host, "Host");
    const code = await getLobbyCode(host);
    await page.goto(path === "direct" ? `/game/${id}` : path === "code" ? `/?code=${code}` : "/");
    const form =
      path === "direct"
        ? joinSeatForm(page)
        : path === "code"
          ? await waitForHydratedJoinByCodeForm(page, code)
          : await waitForHydratedHomeForm(page);
    const field = form.getByRole("textbox").first();
    const button = form.getByRole("button", {
      name: path === "create" ? "Create New Game" : "Join Game",
    });
    const invalid = "ABCDEFGHIJKLMNOPQRSTU";
    await paste(page, field, invalid);
    await button.click();
    await expect(page.getByText("Name must be 20 characters or less.")).toBeVisible();
    await expect(field).toHaveValue(invalid);
    expect(await page.evaluate(() => localStorage.getItem("flip-x_player_name"))).toBe(
      JSON.stringify("Kit"),
    );
    expect(sent).toEqual([]);
    const valid = "🙂".repeat(10);
    await paste(page, field, `  ${valid}  `);
    await twice(button);
    await expect(page.getByText(`You are playing as ${valid}`)).toBeVisible();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain(`"${valid}"`);
    if (path !== "direct")
      expect(await page.evaluate(() => localStorage.getItem("flip-x_player_name"))).toBe(
        JSON.stringify(valid),
      );
    if (path !== "create") await expect(host.getByRole("heading", { name: valid })).toBeVisible();
  });
}
