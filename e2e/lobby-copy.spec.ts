import { expect, test } from "./fixtures";
import { createLobbyAsHost, getLobbyCode, waitForHydratedHomeForm } from "./helpers/match";

test("mobile copy recovers from denial, expires success and clears feedback on navigation", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await createLobbyAsHost(page, "Kit");
  const code = await getLobbyCode(page);
  const invite = page.getByRole("button", { name: "Copy invite link" });
  await expect(invite).toBeVisible();
  const session = await context.newCDPSession(page);
  await session.send("Browser.setPermission", {
    permission: { name: "clipboard-write" },
    setting: "denied",
    origin: new URL(page.url()).origin,
  });
  const copy = page.getByRole("button", { name: "Copy", exact: true });
  await copy.press("Enter");
  const manual = page.getByRole("textbox", { name: "Select and copy this code" });
  await expect(manual).toHaveValue(code);
  await expect(manual).toHaveAttribute("readonly", "");
  await expect(page.getByText("Lobby code copied!")).toHaveCount(0);
  await session.detach();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await copy.evaluate((node) => {
    if (!(node instanceof HTMLButtonElement)) throw new Error("Missing copy button");
    node.click();
    node.click();
  });
  await expect(page.getByRole("button", { name: "Copied", exact: true })).toBeVisible();
  await expect(manual).toHaveCount(0);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
  await expect(copy).toBeVisible();
  await invite.press("Enter");
  await expect(page.getByText("Invite link copied.").first()).toBeVisible();
  await page.goBack();
  await waitForHydratedHomeForm(page);
  await expect(page.getByText("Invite link copied.")).toHaveCount(0);
  await page.goForward();
  expect(await getLobbyCode(page)).toBe(code);
  await expect(copy).toBeVisible();
});

test("real clipboard denial offers the exact invite in Spanish and keyboard retry copies it", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await createLobbyAsHost(page, "Kit");
  const code = await getLobbyCode(page);
  const url = new URL(page.url());
  await context.addCookies([{ name: "NEXT_LOCALE", value: "es", url: page.url() }]);
  await page.reload();
  const invite = page.getByRole("button", { name: "Copiar enlace de invitación" });
  const session = await context.newCDPSession(page);
  await session.send("Browser.setPermission", {
    permission: { name: "clipboard-write" },
    setting: "denied",
    origin: url.origin,
  });
  await invite.press("Enter");
  const manual = page.getByRole("textbox", { name: "Selecciona y copia este enlace" });
  const value = `${url.origin}?code=${code}`;
  await expect(manual).toHaveValue(value);
  await expect(manual).toHaveAttribute("readonly", "");
  await manual.selectText();
  await session.detach();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await invite.press("Space");
  await expect(manual).toHaveCount(0);
  await expect(page.getByText("Enlace copiado.").first()).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);
});
