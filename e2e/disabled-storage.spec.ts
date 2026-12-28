import { expect, test } from "./fixtures";
import { matchSetupForm } from "./helpers/match";

test.use({ launchOptions: { args: ["--disable-local-storage"] } });
test("keeps the form editable with browser storage disabled", async ({ page }) => {
  await page.goto("/");
  const form = matchSetupForm(page);
  await expect(form.getByRole("alert")).toContainText("Allow site storage");
  await form.locator("#playerName").fill("Kit");
  await form.getByRole("button", { name: "Try again" }).click();
  await expect(form.locator("#playerName")).toHaveValue("Kit");
  await expect(form.getByRole("button", { name: "Create New Game" })).toBeDisabled();
});
