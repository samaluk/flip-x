import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createLobbyAsHost, getLobbyCode, waitForHydratedHomeForm } from "./helpers/match";

async function verifyManualCopy(page: Page, button: Locator, manual: Locator, value: string) {
  const context = page.context();
  const session = await context.newCDPSession(page);
  const {
    targetInfo: { browserContextId },
  } = await session.send("Target.getTargetInfo");
  if (!browserContextId) throw new Error("Expected an isolated Chromium context");
  const origin = new URL(page.url()).origin;
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  await page.evaluate(() => navigator.clipboard.writeText("before manual copy"));
  try {
    await session.send("Browser.setPermission", {
      browserContextId,
      origin,
      permission: { name: "clipboard-write" },
      setting: "denied",
    });
    const { result } = await session.send("Runtime.evaluate", {
      expression:
        'navigator.permissions.query({name:"clipboard-write"}).then(permission => permission.state)',
      awaitPromise: true,
    });
    expect(result.value).toBe("denied");
    await button.press("Enter");
    await expect(manual).toHaveValue(value);
    await expect(manual).toHaveAttribute("readonly", "");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("before manual copy");
    await manual.press("ControlOrMeta+a");
    await manual.press("ControlOrMeta+c");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);
  } finally {
    await session.send("Browser.resetPermissions", { browserContextId });
    await session.detach();
  }
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  await page.evaluate(() => navigator.clipboard.writeText("before automatic retry"));
}

test("mobile copy recovers from denial, expires success and clears feedback on navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await createLobbyAsHost(page, "Kit");
  const code = await getLobbyCode(page);
  const invite = page.getByRole("button", { name: "Copy invite link" });
  await expect(invite).toBeVisible();
  const copy = page.getByRole("button", { name: "Copy", exact: true });
  const manual = page.getByRole("textbox", { name: "Select and copy this code" });
  await verifyManualCopy(page, copy, manual, code);
  await expect(page.getByText("Lobby code copied!")).toHaveCount(0);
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
  const manual = page.getByRole("textbox", { name: "Selecciona y copia este enlace" });
  const value = `${url.origin}?code=${code}`;
  await verifyManualCopy(page, invite, manual, value);
  await invite.press("Space");
  await expect(manual).toHaveCount(0);
  await expect(page.getByText("Enlace copiado.").first()).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);
});
