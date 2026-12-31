#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mode=${1:-loopback}
case $mode in
  turso|loopback|e2e|visual|verify) ;;
  *) echo "Unknown suite $mode" >&2; exit 2 ;;
esac
sandbox=$(mktemp -d)
pid=
helper=
stop_helper() {
  if [[ -n $helper ]]; then
    kill -TERM "$helper" 2>/dev/null || true
    wait "$helper"
    helper=
  fi
}
export CHECK_STATE="$sandbox/restart.json"
export FLIPX_DATA="$sandbox/rooms"
unset HOST PUBLIC_ORIGIN FLIPX_REVISION FLIPX_ORIGIN TURSO_DATABASE_URL TURSO_AUTH_TOKEN
if [[ $mode == turso ]]; then
  [[ ${BLOOD_LIBSQL_PORT:-} =~ ^[0-9]+$ ]]
  export TURSO_DATABASE_URL="http://127.0.0.1:$BLOOD_LIBSQL_PORT"
  unset FLIPX_DATA
fi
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
  stop_helper || status=1
  if [[ $status != 0 && -f $sandbox/host.log ]]; then cat "$sandbox/host.log" >&2; fi
  rm -rf -- "$sandbox"
  exit "$status"
}
trap cleanup EXIT
start_server() {
  # Clear the previous port before the parent can read it on restart.
  : >"$sandbox/host.log"
  PORT=0 dist/flip-x "$@" >>"$sandbox/host.log" 2>&1 &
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
if [[ $mode == visual || $mode == verify ]]; then CHECK_PHASE=fixtures dist/checks; fi
start_server
if [[ $mode != visual ]]; then
  CHECK_PHASE=play dist/checks
  if [[ $mode == turso ]]; then
    curl -q --noproxy '*' -fsS --max-time 5 "$TURSO_DATABASE_URL/v2/pipeline" \
      --json '{"requests":[{"type":"execute","stmt":{"sql":"UPDATE rooms SET version=version+1"}},{"type":"close"}]}' |
      grep -F '"affected_row_count":1' >/dev/null
    CHECK_PHASE=conflict dist/checks
    helper=$pid
    writer=$PORT
    start_server
    reader=$PORT
    CHECK_PHASE=overlap OTHER_PORT=$reader PORT=$writer dist/checks
    stop_helper
  fi
  stop_server
  start_server
  CHECK_PHASE=restart dist/checks
fi
if [[ $mode == e2e || $mode == verify ]]; then
  scripts/test-chromium.sh
  scripts/chromium.sh browser
  scripts/chromium.sh blocked
fi
if [[ $mode == visual || $mode == verify ]]; then scripts/chromium.sh visual; fi
stop_server
if [[ $mode == loopback || $mode == verify || $mode == turso ]]; then
  start_server --bind 127.0.0.1 --public-origin https://table.example:443
  base="http://127.0.0.1:$PORT"
  probe() {
    curl -q --noproxy '*' -sS --max-time 3 -o "$sandbox/body" -w '%{http_code}' "$@"
  }
  [[ $(probe "$base/healthz") == 200 ]]
  [[ $(probe "$base/") == 403 ]]
  [[ $(probe "$base/" -H 'Host: table.example' -H 'X-Forwarded-Host: evil.example') == 200 ]]
  origin_hex=$(printf '%s' '"https://table.example"' | od -An -tx1 | tr -d ' \n')
  grep -Fq "$origin_hex" "$sandbox/body"
  [[ $(probe "$base/api/rooms" -X POST -H 'Host: table.example' -H 'Origin: http://table.example') == 403 ]]
  [[ $(probe "$base/api/live" -H 'Host: table.example' -H 'Origin: https://evil.example') == 403 ]]
  [[ $(probe "$base/" -H 'Host: table.example' -H 'Origin: https://table.example' -H 'Origin: https://evil.example') == 400 ]]
  stop_server
  echo 'ok  health probe · HTTPS bootstrap · exact Host and Origin · duplicate headers'
fi
if [[ $mode == turso ]]; then
  CHECK_PHASE=delayed dist/checks >"$sandbox/mock.log" 2>&1 &
  helper=$!
  for _ in {1..100}; do
    mock=$(sed -n 's/^Mock \([0-9]*\)$/\1/p' "$sandbox/mock.log")
    if [[ -n $mock ]]; then break; fi
    sleep 0.05
  done
  [[ -n $mock ]]
  export TURSO_DATABASE_URL="http://127.0.0.1:$mock"
  start_server
  base="http://127.0.0.1:$PORT"
  session="X-Flip-Session: 91cfa9203afdfc35664c0730ebaaf647"
  curl -q --noproxy '*' -sS --max-time 6 -o /dev/null -w '%{http_code}' "$base/api/rooms/ABCD/colors" -H "$session" --json null >"$sandbox/slow" &
  slow=$!
  for _ in {1..100}; do
    if grep -q 'holding ABCD' "$sandbox/mock.log"; then break; fi
    sleep 0.02
  done
  grep -q 'holding ABCD' "$sandbox/mock.log"
  [[ $(probe "$base/healthz" --max-time 1) == 200 ]]
  [[ $(probe "$base/api/rooms" --max-time 1 -H "$session" \
    --json '{"id":"fast","host":{"name":"June","color":"red"}}') == 201 ]]
  [[ ! -s $sandbox/slow ]]
  curl -q --noproxy '*' -fsS --max-time 1 -X POST "$TURSO_DATABASE_URL/release"
  wait "$slow"
  [[ $(cat "$sandbox/slow") == 409 ]]
  stop_server
  stop_helper
  echo 'ok  health and second room creation completed during a stalled Turso read'
fi
