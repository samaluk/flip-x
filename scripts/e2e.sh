#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
sandbox=$(mktemp -d)
pid=
export CHECK_STATE="$sandbox/restart.json"
export FLIPX_DATA="$sandbox/rooms"
unset FLIPX_REVISION FLIPX_ORIGIN CHECK_STORAGE
stop_server() {
  if [[ -n $pid ]]; then
    kill -TERM "$pid" 2>/dev/null || true
    wait "$pid"
    pid=
  fi
}
cleanup() {
  stop_server || cat "$sandbox/host.log" >&2
  rm -rf "$sandbox"
}
trap cleanup EXIT
start_server() {
  PORT=0 dist/flip-x >"$sandbox/host.log" 2>&1 &
  pid=$!
  for ((i=0; i<100; i++)); do
    PORT=$(sed -n 's|^Flip-X  http://127\.0\.0\.1:\([0-9]*\)$|\1|p' "$sandbox/host.log")
    if [[ -n $PORT ]]; then export PORT; return; fi
    if ! kill -0 "$pid" 2>/dev/null; then break; fi
    sleep 0.05
  done
  cat "$sandbox/host.log" >&2
  echo 'The isolated server failed to listen.' >&2
  exit 1
}
CHECK_PHASE=fixtures dist/checks
start_server
if [[ ${1:-all} != visual ]]; then
  CHECK_PHASE=play dist/checks
  stop_server
  start_server
  CHECK_PHASE=restart dist/checks
  CHECK_PHASE=browser scripts/chromium.sh
  CHECK_PHASE=browser CHECK_STORAGE=blocked scripts/chromium.sh
fi
if [[ ${1:-all} != e2e ]]; then CHECK_PHASE=visual scripts/chromium.sh; fi
