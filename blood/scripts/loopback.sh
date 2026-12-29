#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
sandbox=$(mktemp -d)
pid=
export CHECK_STATE="$sandbox/restart.json"
export FLIPX_DATA="$sandbox/rooms"
unset FLIPX_REVISION FLIPX_ORIGIN
stop_server() {
  if [[ -n $pid ]]; then
    local stopping=$pid
    pid=
    kill -TERM "$stopping" 2>/dev/null || true
    wait "$stopping"
  fi
}
cleanup() {
  local status=$?
  stop_server || status=1
  if [[ $status != 0 && -f $sandbox/host.log ]]; then cat "$sandbox/host.log" >&2; fi
  rm -rf -- "$sandbox"
  exit "$status"
}
trap cleanup EXIT
start_server() {
  # Clear the previous port before the parent can read it on restart.
  : >"$sandbox/host.log"
  PORT=0 dist/flip-x >>"$sandbox/host.log" 2>&1 &
  pid=$!
  for ((i=0; i<100; i++)); do
    PORT=$(sed -n 's|^Flip-X  http://127\.0\.0\.1:\([0-9]*\)$|\1|p' "$sandbox/host.log")
    if [[ -n $PORT ]]; then export PORT; return; fi
    if ! kill -0 "$pid" 2>/dev/null; then break; fi
    sleep 0.05
  done
  echo 'The isolated server failed to listen.' >&2
  exit 1
}
start_server
CHECK_PHASE=play dist/checks
stop_server
start_server
CHECK_PHASE=restart dist/checks
stop_server
