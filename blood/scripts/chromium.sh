#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077

case ${1:-} in
  browser|blocked|visual) ;;
  *) echo 'Expected browser, blocked or visual' >&2; exit 2 ;;
esac

if [[ -z ${CHROMIUM:-} ]]; then
  for exe in chromium chromium-browser google-chrome chrome-headless-shell; do
    if command -v "$exe" >/dev/null; then CHROMIUM="$exe"; break; fi
  done
fi
if [[ -z ${CHROMIUM:-} ]]; then
  # Reuse the newest installed shell by numeric revision without running Playwright.
  latest=-1
  for dir in "${XDG_CACHE_HOME:-$HOME/.cache}"/ms-playwright/chromium*; do
    exe="$dir/chrome-headless-shell-linux64/chrome-headless-shell"
    revision=${dir##*-}
    if [[ -f $exe && -x $exe && $revision =~ ^[0-9]+$ ]] && (( 10#$revision > latest )); then
      CHROMIUM="$exe"
      latest=$((10#$revision))
    fi
  done
fi
if [[ -z ${CHROMIUM:-} ]] || ! command -v "$CHROMIUM" >/dev/null; then
  printf 'Set CHROMIUM to a local Chromium or chrome-headless-shell executable.\n' >&2
  exit 1
fi

printf 'Launching %s (%s)\n' "$CHROMIUM" "$1" >&2
profile=$(mktemp -d)
pid=
cleanup() {
  local attempt
  if [[ -n $pid ]]; then
    kill -TERM "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  # Chrome's network service can finish writing after its parent exits.
  # Suppress transient errors, then let the last removal report any failure.
  for ((attempt=0; attempt<5; attempt++)); do
    if rm -rf -- "$profile" 2>/dev/null; then return; fi
    sleep 0.1
  done
  rm -rf -- "$profile"
}
trap cleanup EXIT

wait_for_chromium() {
  local i
  local -a endpoint
  for ((i=0; i<150; i++)); do
    if [[ -s "$profile/DevToolsActivePort" ]]; then
      mapfile -t endpoint < "$profile/DevToolsActivePort"
      if [[ ${endpoint[0]:-} =~ ^[0-9]+$ && ${endpoint[1]:-} == /devtools/browser/* ]]; then
        export CHROME_SOCKET="ws://127.0.0.1:${endpoint[0]}${endpoint[1]}"
        return
      fi
    fi
    if ! kill -0 "$pid" 2>/dev/null; then break; fi
    sleep 0.1
  done
  cat "$profile/chrome.log" >&2
  echo 'Chromium did not publish a DevTools endpoint.' >&2
  return 1
}

extra=()
if [[ $1 == blocked ]]; then extra+=(--disable-local-storage); fi

# Keep Chrome's temporary singleton socket inside the directory we own.
TMPDIR="$profile" "$CHROMIUM" --headless --hide-scrollbars --user-data-dir="$profile" --remote-debugging-address=127.0.0.1 \
  --lang=en-US --font-render-hinting=none --disable-lcd-text --force-color-profile=srgb --no-proxy-server \
  --remote-debugging-port=0 --disable-background-networking --disable-component-update \
  --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost" \
  --disable-sync --disable-extensions --disable-default-apps --no-first-run --disable-gpu \
  --no-default-browser-check --disable-dev-shm-usage --renderer-process-limit=3 \
  "${extra[@]}" about:blank >"$profile/chrome.log" 2>&1 &
pid=$!
wait_for_chromium
CHECK_PHASE="$1" dist/checks
