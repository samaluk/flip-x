#!/usr/bin/env bash
# Run Vitest browser VRT in Playwright's Linux image so screenshots match CI and other machines.
# Usage: scripts/vrt-docker.sh          # compare against baselines
#        scripts/vrt-docker.sh --update # refresh baselines after intentional UI changes
#
# On GitHub Actions (ubuntu-latest), set SKIP_VRT_DOCKER_INSTALL=1 so the job reuses the
# runner's Linux node_modules instead of pnpm install inside Docker — saves CI minutes.
# Do not use SKIP on macOS/Windows: host node_modules targets the wrong OS/arch for the
# container (e.g. rolldown native bindings). The anonymous node_modules volume + inner
# pnpm install forces a Linux install that matches the image — use that locally.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# Derive from package.json so Renovate Playwright bumps stay in sync with the Docker tag.
# https://playwright.dev/docs/docker
PLAYWRIGHT_VERSION="$(node -p "require('${ROOT}/package.json').devDependencies['@playwright/test']")"
if [[ -z "${PLAYWRIGHT_VERSION}" || "${PLAYWRIGHT_VERSION}" == "undefined" ]]; then
  echo "error: @playwright/test version missing from package.json" >&2
  exit 1
fi
IMAGE="mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble"

EXTRA=()
if [[ "${1:-}" == "--update" ]]; then
  EXTRA+=(--update)
fi

VRT_CMD=(./node_modules/.bin/vp test run --project browser)
if [[ ${#EXTRA[@]} -gt 0 ]]; then
  VRT_CMD+=("${EXTRA[@]}")
fi

if [[ "${SKIP_VRT_DOCKER_INSTALL:-}" == "1" ]]; then
  docker run --rm \
    -v "$ROOT:/app" \
    -w /app \
    -e CI=true \
    -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    "$IMAGE" \
    bash -lc "$(printf '%q ' "${VRT_CMD[@]}")"
else
  PNPM_PACKAGE="$(node -p "require(process.argv[1]).packageManager" "$ROOT/package.json")"
  docker run --rm \
    -v "$ROOT:/app" \
    -v /app/node_modules \
    -w /app \
    -e CI=true \
    "$IMAGE" \
    bash -c 'npm exec --yes --package "$1" -- pnpm install --frozen-lockfile &&
      ./node_modules/.bin/vp run playwright:install &&
      exec "${@:2}"' bash "$PNPM_PACKAGE" "${VRT_CMD[@]}"
fi
