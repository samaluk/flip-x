#!/usr/bin/env bash

set -euo pipefail

root=$(git rev-parse --show-toplevel)
base=$(git rev-parse --verify HEAD)
staged_tree=$(git -C "$root" write-tree)
scratch=$(mktemp -d "$(git rev-parse --absolute-git-dir)/fallow-staged.XXXXXXXX")
trap 'rm -rf -- "$scratch"' EXIT

while IFS= read -r variable; do
  unset "$variable"
done < <(git rev-parse --local-env-vars)

snapshot="$scratch/repo"
git -c init.defaultBranch=main clone --quiet --shared --no-checkout --template= -- "$root" "$snapshot"
git -C "$snapshot" update-ref --no-deref HEAD "$base"
git -C "$snapshot" read-tree --reset -u "$staged_tree"

if [[ -e "$snapshot/node_modules" || -L "$snapshot/node_modules" ]]; then
  printf '%s\n' 'Staged Fallow audit refuses a tracked node_modules path.' >&2
  exit 2
fi
cp -al "$root/node_modules/." "$snapshot/node_modules"
rm -f -- "$snapshot/node_modules/.gitignore"
printf '%s\n' '/*' > "$snapshot/node_modules/.gitignore"

cd "$snapshot"
FALLOW_COVERAGE="$root/coverage/coverage-final.json" \
  ./node_modules/.bin/fallow audit --base "$base" --coverage-root "$root" --quiet "$@"
