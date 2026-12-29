import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { defineConfig, devices } from "@playwright/test";

const appPort = process.env.E2E_PORT ?? "3001";
const workerPort = process.env.E2E_WORKER_PORT ?? "8788";
const appUrl = `http://127.0.0.1:${appPort}`;
const workerUrl = `http://127.0.0.1:${workerPort}`;
// Every run starts with no matches, away from the Worker used for development.
const workerStorage = mkdtempSync(join(tmpdir(), "flip-x-e2e-"));

export default defineConfig({
  testDir: "./e2e",
  // The Landmines baseline covers this one suite timeout. The gameplay test
  // creates and starts a match before its helper can spend up to 90s waiting
  // for an enabled Hit button as it resolves pending action targets.
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    // The `instant` fixture in `e2e/fixtures.ts` passes this to `@next/playwright`.
    baseURL: appUrl,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `node scripts/prepare-worker.mjs && node_modules/.bin/wrangler dev --local --config .wrangler/local.json --var ALLOW_STACKED_DECKS:true --port ${workerPort} --persist-to ${workerStorage}`,
      url: `${workerUrl}/lobbies/none`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // pnpm 12.6 puts scripts in a separate process group, so Playwright's
      // SIGKILL leaves Next.js alive with open output pipes and hangs teardown.
      // Launch Next directly so Playwright owns its process group (pnpm/pnpm#15555).
      command: `node scripts/stop-next-dev.mjs && node node_modules/next/dist/bin/next dev --port ${appPort}`,
      url: appUrl,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { NEXT_PUBLIC_MATCH_SERVER_URL: workerUrl },
    },
  ],
});
