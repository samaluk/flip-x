#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077

if [[ -z ${CHROMIUM:-} ]]; then
  for exe in chromium chromium-browser google-chrome chrome-headless-shell; do
    if command -v "$exe" > /dev/null; then CHROMIUM="$exe"; break; fi
  done
fi
if [[ -z ${CHROMIUM:-} ]]; then
  printf 'Set CHROMIUM to a local Chromium or chrome-headless-shell executable.\n' >&2
  exit 1
fi

profile=$(mktemp -d)
pid=
cleanup() {
  if [[ -n $pid ]]; then
    kill -TERM "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  rm -rf "$profile"
}
trap cleanup EXIT
extra=()
if [[ ${CHECK_STORAGE:-} == blocked ]]; then extra+=(--disable-local-storage); fi

"$CHROMIUM" --headless --hide-scrollbars --user-data-dir="$profile" --remote-debugging-address=127.0.0.1 \
  --lang=en-US --font-render-hinting=none --disable-lcd-text --force-color-profile=srgb --no-proxy-server \
  --remote-debugging-port=0 --disable-background-networking --disable-component-update \
  --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost" \
  --disable-sync --disable-extensions --disable-default-apps --no-first-run --disable-gpu \
  --no-default-browser-check --disable-dev-shm-usage --renderer-process-limit=3 \
  "${extra[@]}" about:blank >"$profile/chrome.log" 2>&1 &
pid=$!
for ((i=0; i<150; i++)); do
  if [[ -s "$profile/DevToolsActivePort" ]]; then break; fi
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  sleep 0.1
done
if [[ ! -s "$profile/DevToolsActivePort" ]]; then cat "$profile/chrome.log" >&2; exit 1; fi
mapfile -t endpoint < "$profile/DevToolsActivePort"
export CHROME_SOCKET="ws://127.0.0.1:${endpoint[0]}${endpoint[1]}"
CHECK_PHASE="${CHECK_PHASE:-browser}" dist/checks
