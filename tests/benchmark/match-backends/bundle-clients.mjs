/** Bundles each app's own client library the same way, minified for production, for Node. */
import { createRequire } from "node:module";
import path from "node:path";

import { OLD, ROOT, WORK } from "./settings.mjs";

const fromWrangler = createRequire(
  createRequire(path.join(ROOT, "package.json")).resolve("wrangler/package.json"),
);
const esbuild = await import(fromWrangler.resolve("esbuild"));
const shared = {
  bundle: true,
  minify: true,
  platform: "node",
  format: "esm",
  define: { "process.env.NODE_ENV": '"production"' },
  banner: { js: 'import{createRequire as r}from"node:module";const require=r(import.meta.url);' },
  logLevel: "error",
};
await esbuild.build({
  ...shared,
  stdin: {
    contents:
      'export {ConvexReactClient} from "convex/react"; export {anyApi} from "convex/server";',
    resolveDir: OLD,
  },
  outfile: path.join(WORK, "client-convex.mjs"),
});
await esbuild.build({
  ...shared,
  stdin: {
    contents: 'export {MatchConnection} from "./game/client/match-connection.ts";',
    resolveDir: ROOT,
  },
  alias: { "@": ROOT },
  outfile: path.join(WORK, "client-worker.mjs"),
});
