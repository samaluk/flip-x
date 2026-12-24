#!/usr/bin/env bash
# Explores the Tear systems side by side. Options go to every `tear test`, for example --seed 7.
# Usage: scripts/tear.sh [tear test options]
set -euo pipefail

cd "$(dirname "$0")/.."
# Tear's native shim makes each step about six times slower. It covers what this app never uses
# (SQLite's own clock and randomness), and replays are the same without it.
export TEAR_DET="${TEAR_DET:-0}"

pids=()
for system in table lobby rounds; do
  node_modules/.bin/tear test "tests/tear/$system.system.ts" \
    --conditions development --schedule random --fixed "$@" &
  pids+=("$!")
done

status=0
for pid in "${pids[@]}"; do
  wait "$pid" || status=1
done
exit "$status"
