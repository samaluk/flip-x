import type { Route } from "@playwright/test";
import * as Schema from "effect/Schema";
import { CreateMatchBody, CreatedMatch } from "../game/protocol/match-http";
import { expect, test } from "./fixtures";
import { createLobbyAsHost, getLobbyCode, waitForHydratedHomeForm } from "./helpers/match";

const decodeCreated = Schema.decodeUnknownSync(CreatedMatch);

for (const rotate of [false, true]) {
  const title = rotate
    ? "a new browser session cannot inherit a hidden Create result"
    : "restoring a pending Create opens the one match the Worker accepted";
  test(title, async ({ page, context }) => {
    const accepted: string[] = [];
    const sessions: string[] = [];
    const held = Promise.withResolvers<string>();
    const release = Promise.withResolvers<void>();
    let posts = 0;
    await page.route("**/matches", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      posts++;
      sessions.push(
        Schema.decodeUnknownSync(CreateMatchBody)(route.request().postDataJSON()).sessionId,
      );
      const response = await route.fetch();
      const { matchId, outcome } = decodeCreated(await response.json());
      if ("accepted" in outcome) accepted.push(matchId);
      if (posts > 1) {
        held.resolve(matchId);
        await release.promise;
      }
      await route.fulfill({ response });
    });

    const first = await createLobbyAsHost(page, "Kit");
    const firstCode = await getLobbyCode(page);
    await page.goBack();
    const form = await waitForHydratedHomeForm(page);
    const create = form.getByRole("button", { name: "Create New Game" });
    await form.locator("#playerName").fill("Val");
    await create.click();
    const second = await held.promise;
    expect(second).not.toBe(first);

    const originalTable = async () => {
      await page.goForward();
      await expect(page).toHaveURL(new RegExp(`/game/${first}$`));
      expect(await getLobbyCode(page)).toBe(firstCode);
    };
    const delivered = page.waitForResponse(
      (response) => response.url().endsWith("/matches") && response.request().method() === "POST",
    );
    try {
      await originalTable();
      await page.goBack();
      await expect(create).toBeDisabled();
      await expect(form.locator("#playerName")).toHaveValue("Val");
      await originalTable();
      if (rotate) {
        const other = await context.newPage();
        await other.goto("/");
        await waitForHydratedHomeForm(other);
        await other.evaluate(() =>
          localStorage.setItem("flip-x.anonymous-session-id", crypto.randomUUID()),
        );
        await other.close();
      }
    } finally {
      release.resolve();
    }
    await (await delivered).finished();
    await expect(page).toHaveURL(new RegExp(`/game/${first}$`));
    await page.goBack();
    if (rotate) {
      await expect(create).toBeEnabled();
      await expect(form.locator("#playerName")).toHaveValue("Val");
      await create.click();
      await expect(page.getByText("You are playing as Val")).toBeVisible();
      expect(posts).toBe(3);
      expect(new Set(accepted).size).toBe(3);
      expect(sessions[2] === sessions[1]).toBe(false);
      await expect(page).toHaveURL(new RegExp(`/game/${accepted[2]}$`));
      return;
    }
    await expect(page.getByText("You are playing as Val")).toBeVisible();
    expect({ posts, accepted }).toEqual({ posts: 2, accepted: [first, second] });
    await expect(page).toHaveURL(new RegExp(`/game/${second}$`));
  });
}

async function rejectCreate(route: Route) {
  const body = Schema.decodeUnknownSync(CreateMatchBody)(route.request().postDataJSON());
  const response = await route.fetch({ postData: JSON.stringify({ ...body, hostName: "" }) });
  expect(decodeCreated(await response.json()).outcome).toMatchObject({
    rejected: { _tag: "InvalidHostName" },
  });
  return response;
}

test("a failed Create allows one fresh request on explicit retry", async ({ page }) => {
  let posts = 0;
  await page.route("**/matches", async (route) => {
    if (++posts === 1) await route.fulfill({ response: await rejectCreate(route) });
    else await route.continue();
  });
  await page.goto("/");
  const form = await waitForHydratedHomeForm(page);
  await form.locator("#playerName").fill("Val");
  const create = form.getByRole("button", { name: "Create New Game" });
  await create.click();
  const notifications = page.getByRole("region", { name: "Notifications" });
  await expect(notifications.getByText("Enter a valid host name.", { exact: true })).toBeVisible();
  await create.click();
  await expect(page.getByText("You are playing as Val")).toBeVisible();
  expect(posts).toBe(2);
});

test("a delayed Create rejection cannot interrupt a newer Join", async ({ isolated }) => {
  const host = await (await isolated.create()).newPage();
  const guest = await (await isolated.create()).newPage();
  const matchId = await createLobbyAsHost(host, "Kit");
  const code = await getLobbyCode(host);
  const held = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await guest.route("**/matches", async (route) => {
    const response = await rejectCreate(route);
    held.resolve();
    await release.promise;
    await route.fulfill({ response });
  });
  await guest.goto("/");
  const form = await waitForHydratedHomeForm(guest);
  await form.locator("#playerName").fill("Val");
  await form.getByRole("button", { name: "Create New Game" }).click();
  await held.promise;
  await form.getByRole("button", { name: "Join Existing Game" }).click();
  await form.locator("#joinCode").fill(code);
  const delivered = guest.waitForResponse("**/matches");
  const joining = guest.waitForRequest("**/matches/*/requests");
  await form.getByRole("button", { name: "Join Game" }).click();
  await joining;
  release.resolve();
  await (await delivered).finished();
  await expect(guest.getByText("You are playing as Val")).toBeVisible();
  await expect(guest).toHaveURL(new RegExp(`/game/${matchId}$`));
  await expect(guest.getByText("Enter a valid host name.")).toHaveCount(0);
});
