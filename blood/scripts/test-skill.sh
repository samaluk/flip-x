#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sandbox=$(mktemp -d)
trap 'rm -rf -- "$sandbox"' EXIT
mkdir "$sandbox/blood"
cp -R flipx toolchain "$sandbox/blood/"
cd "$sandbox"
skill=.agents/skills/blood

reject_drift() {
  if ./blood/flipx "$1" >log 2>&1 || ! grep -Fq './blood/flipx sync-skill' log; then
    cat log >&2
    echo "Expected $1 to report a skill mismatch with the refresh command." >&2
    exit 1
  fi
}

./blood/flipx sync-skill
./blood/flipx check-skill
echo stale >>"$skill/std.sig"
reject_drift check-skill
touch "$skill/obsolete"
./blood/flipx sync-skill
[[ ! -e $skill/obsolete ]]
./blood/flipx check-skill
sed 's|"github:anomalyco/blood" = .*|"github:anomalyco/blood" = "v999.0.0"|' blood/toolchain/mise.toml >next
mv next blood/toolchain/mise.toml
reject_drift check
reject_drift verify
echo 'ok  Blood skill refresh · content drift · compiler upgrade'
