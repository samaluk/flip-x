import { expect, type Page } from "@playwright/test";

/** Skeleton placeholders from `GamePageLoading` (table chrome, not live match UI). */
export function gameInstantShell(page: Page) {
  return page.locator(".max-w-7xl [data-slot='skeleton']");
}

export async function expectGameInstantShell(page: Page) {
  await expect(gameInstantShell(page).first()).toBeVisible();
}

/**
 * Next.js blocks `fetch` during an instant scope, so the request that leads to a navigation has to
 * leave before the scope starts. This holds its response until the scope is ready for it.
 */
export async function holdResponse(page: Page, url: RegExp) {
  const asked = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  await page.route(url, async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    asked.resolve();
    await released.promise;
    await route.fulfill({ response });
  });
  return { arrived: asked.promise, release: () => released.resolve() };
}
