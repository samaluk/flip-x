#!/usr/bin/env bash
# Exports the original revision, deploys it to an isolated local Convex, and builds both sides.
# Uses no account, no hosted deployment and no existing data. Everything lands in $BENCH_WORK.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
original=2bfdc8d
work="${BENCH_WORK:-${TMPDIR:-/tmp}/bench-1344}"
cd "$root"

for port in 3950 3951; do
  if ss -ltnH "sport = :$port" | grep -q .; then
    echo "Port $port is in use. Find its owner with: ss -ltnp 'sport = :$port'" >&2
    exit 1
  fi
done
# Only ever clears a folder that this script made.
marker="$work/.made-by-flip-x-benchmark"
if [ -e "$work" ] && [ ! -e "$marker" ]; then
  echo "$work wasn't made by this script, so it stays. Choose another BENCH_WORK." >&2
  exit 1
fi
rm -rf "$work"
mkdir -p "$work/old"
touch "$marker"
git archive "$original" | tar -x -C "$work/old"
rm "$work/old/mise.toml" # an exported copy isn't a trusted mise directory
git init -q "$work/old"
(cd "$work/old" && CI=1 pnpm install --frozen-lockfile)

echo "Deploying $original to a local Convex on port 3950"
export CONVEX_AGENT_MODE=anonymous
(
  cd "$work/old"
  node_modules/.bin/convex dev --typecheck disable --local-cloud-port 3950 --local-site-port 3951 >dev.log 2>&1 &
  cli=$!
  # The CLI leaves its backend running. Stop it only if it runs from this folder, on this port.
  stop() {
    kill "$cli" 2>/dev/null || true
    for pid in $(pgrep -u "$(id -u)" -f "convex-local-backend .*--port 3950" || true); do
      [ "$(readlink "/proc/$pid/cwd")" = "$(readlink -f "$work/old")" ] && kill -INT "$pid"
    done
    for _ in $(seq 100); do
      ss -ltnH "sport = :3950" | grep -q . || return 0
      sleep 0.1
    done
    echo "The local Convex still holds port 3950" >&2
    return 1
  }
  trap stop EXIT
  until grep -q "POSTHOG_PROJECT_TOKEN" dev.log; do sleep 0.5; done
  # The schema requires the variable. Empty turns analytics off, like the Worker without a token.
  node_modules/.bin/convex env set POSTHOG_PROJECT_TOKEN ""
  until grep -q "Convex functions ready" dev.log; do sleep 0.5; done
)
cp -r "$work/old/.convex/local/default" "$work/convex-template"

echo "Bundling the Worker and both clients"
node scripts/prepare-worker.mjs
WRANGLER_SEND_METRICS=false node_modules/.bin/wrangler deploy --config .wrangler/local.json --dry-run --outdir "$work/worker" >/dev/null
node "$here/bundle-clients.mjs"
bun --conditions=development "$here/make-games.ts"
