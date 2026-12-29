import alchemy from "alchemy";
import { DurableObjectNamespace, Worker } from "alchemy/cloudflare";
import { CloudflareStateStore } from "alchemy/state";

import { compatibilityDate, durableObjects, workerName } from "./scripts/match-worker.mjs";

if (process.env.GITHUB_EVENT_NAME !== "push" || process.env.GITHUB_REF !== "refs/heads/master") {
  throw new Error("Only the master push workflow deploys the production Worker.");
}
for (const key of [
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_API_TOKEN",
  "ALCHEMY_PASSWORD",
  "ALCHEMY_STATE_TOKEN",
]) {
  if (!process.env[key]) throw new Error(`Missing deployment secret ${key}`);
}

const app = await alchemy("flip-x", {
  stage: "production",
  stateStore: (scope) => new CloudflareStateStore(scope, { scriptName: "flip-x-alchemy-state" }),
});

const token = process.env.POSTHOG_PROJECT_TOKEN;
await Worker("matches", {
  name: workerName,
  adopt: true,
  delete: false,
  url: true,
  compatibilityDate,
  // Ship the same workerd-conditioned JS and compiled Wasm as build:worker.
  entrypoint: "dist/worker/index.js",
  noBundle: true,
  sourceMap: false,
  bindings: {
    ...Object.fromEntries(
      Object.entries(durableObjects).map(([name, className]) => [
        name,
        DurableObjectNamespace(name, { className, sqlite: true }),
      ]),
    ),
    ...(token ? { POSTHOG_PROJECT_TOKEN: alchemy.secret(token) } : {}),
  },
});
await app.finalize();
