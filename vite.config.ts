import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { playwright } from "vite-plus/test/browser-playwright";
import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    sortTailwindcss: false,
    ignorePatterns: [
      "*.md",
      "*/_generated/*",
      "game/engine/_generated/*",
      "shared/ui/**",
      "fallow-baselines/**",
    ],
  },
  lint: {
    ignorePatterns: [
      ".next/**",
      "node_modules/**",
      "coverage/**",
      "dist/**",
      "build/**",
      "game/engine/_generated/**",
      "public/**",
      "shared/ui/**",
      "tests/**",
      "**/*.test.ts",
      "**/*.test.tsx",
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    categories: {
      correctness: "error",
      suspicious: "error",
    },
    plugins: ["typescript", "react", "jsx-a11y", "unicorn"],
    jsPlugins: ["eslint-plugin-i18next", "@shadcn/lint"],
    settings: {
      shadcn: {
        note: "See DESIGN.md for palette, spacing, and approved component treatments.",
      },
    },
    rules: {
      "react/react-in-jsx-scope": "off",
      // React Compiler strict rules (oxlint 1.79+): `correctness` and
      // `suspicious` already cover most compiler rules. Enable the
      // remaining strict-appropriate opt-in rules; leave `react/todo`
      // off — it reports compiler bail-outs (e.g., try/finally) that are
      // idiomatic in this codebase and upstream ships it off by default.
      // See https://oxc.rs/blog/2026-08-18-react-compiler-support
      "react/no-deriving-state-in-effects": "error",
      "react/unsupported-syntax": "error",
      "react/invariant": "error",
      "react/syntax": "error",
      "react/rule-suppression": "warn",
      // Convex exports use `_id`; Effect tagged errors use `_tag`.
      "no-underscore-dangle": ["error", { allow: ["_id", "_tag"] }],
      "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "typescript/no-unsafe-type-assertion": "error",
      "typescript/no-unnecessary-type-assertion": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-non-null-assertion": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-argument": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/ban-ts-comment": [
        "error",
        { "ts-ignore": true, "ts-nocheck": true, "ts-expect-error": "allow-with-description" },
      ],
      // Type-aware rollout: keep the noisiest strict rules visible but non-blocking.
      "typescript/no-unnecessary-type-conversion": "warn",
      "typescript/consistent-return": "warn",
      "typescript/no-unnecessary-type-arguments": "warn",
      "typescript/no-unnecessary-type-parameters": "warn",
      "typescript/no-redundant-type-constituents": "warn",
      "typescript/no-misused-promises": "warn",
      "typescript/no-floating-promises": "error",
      "i18next/no-literal-string": ["error", { markupOnly: true }],
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            { pattern: "^RadioGroupItem$", allow: ["layout", "color"] },
            { pattern: "^AvatarFallback$", allow: ["layout", "color"] },
          ],
        },
      ],
      "shadcn/no-raw-colors": "error",
      "shadcn/no-arbitrary-values": ["error", { allow: ["layout"] }],
      "shadcn/no-inline-styles": "error",
      "shadcn/require-static-classes": "error",
      "shadcn/no-unknown-classes": "error",
    },
    overrides: [
      {
        files: ["shared/ui/**"],
        rules: {
          "shadcn/no-restyle": "off",
          "shadcn/no-arbitrary-values": "off",
          "shadcn/require-static-classes": "off",
        },
      },
      {
        files: ["game/cards/**"],
        rules: {
          "shadcn/no-inline-styles": "off",
          "shadcn/no-raw-colors": "off",
        },
      },
    ],
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname),
    },
  },
  test: {
    globals: true,
    server: {
      deps: {
        inline: ["next-intl"],
      },
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json"],
      exclude: ["**/node_modules/**", "**/.next/**", "**/_generated/**"],
    },
    projects: [
      {
        test: {
          name: "engine",
          isolate: false,
          environment: "node",
          setupFiles: ["./tests/fresh-modules.ts"],
          include: ["tests/unit/engine/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "infrastructure",
          isolate: false,
          environment: "node",
          setupFiles: ["./tests/fresh-modules.ts"],
          include: ["tests/unit/infrastructure/**/*.test.ts", "tests/unit/shared/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "contract",
          isolate: false,
          environment: "node",
          setupFiles: ["./tests/fresh-modules.ts"],
          include: ["tests/contract/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "ui",
          isolate: false,
          environment: "jsdom",
          setupFiles: ["./tests/fresh-modules.ts", "./tests/setup.ts"],
          include: ["game/**/*.test.tsx", "tests/integration/**/*.test.tsx"],
        },
      },
      {
        test: {
          name: "match",
          isolate: false,
          environment: "node",
          setupFiles: ["./tests/fresh-modules.ts"],
          include: ["tests/unit/match/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "worker",
          environment: "node",
          include: ["tests/worker/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "traces",
          environment: "node",
          include: ["tests/traces/**/*.test.ts"],
          testTimeout: 60_000,
        },
      },
      {
        test: {
          name: "browser",
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({
              launchOptions: {
                timeout: 60_000,
              },
            }),
            instances: [
              {
                browser: "chromium",
                viewport: { width: 1440, height: 2400 },
              },
            ],
            screenshotFailures: false,
            expect: {
              toMatchScreenshot: {
                comparatorName: "pixelmatch",
                comparatorOptions: {
                  threshold: 0.2,
                  allowedMismatchedPixelRatio: 0.02,
                },
                resolveScreenshotPath: ({ root, testFileDirectory, testFileName, arg, ext }) =>
                  path.join(
                    root,
                    testFileDirectory,
                    "__screenshots__",
                    testFileName,
                    `${arg}${ext}`,
                  ),
              },
            },
          },
          include: ["tests/**/*.vitest.tsx", "game/**/*.vitest.tsx"],
          exclude: ["**/*.test.ts", "**/*.test.tsx"],
          setupFiles: ["./tests/browser-setup.ts"],
          css: true,
          testTimeout: 60_000,
        },
      },
    ],
  },
});
