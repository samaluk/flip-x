#!/usr/bin/env bash
# Runs today's Tear model against the app sources of another commit, in a throwaway export.
# Usage: scripts/tear-at.sh <commit> [tear test options]
set -euo pipefail

commit="$1"
shift
repo="$(git rev-parse --show-toplevel)"
export_dir="$(mktemp -d "${TMPDIR:-/tmp}/flip-x-tear.XXXXXX")"
trap 'rm -rf "$export_dir"' EXIT

git -C "$repo" archive "$commit" | tar -x -C "$export_dir"
rm -rf "$export_dir/tests"
cp -R "$repo/tests" "$export_dir/tests"
ln -s "$repo/node_modules" "$export_dir/node_modules"

cd "$export_dir"
"$repo/node_modules/.bin/tear" test tests/tear/shared-table.tear.ts --conditions development "$@"
