#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

runtime=_generated/blood-dom.min.js
expected=2850379acfa1680484da9504560597295fb59ccc5eba82e822b81c76b53ad0de
if command -v sha256sum >/dev/null; then
  digest=$(sha256sum "$runtime")
else
  digest=$(shasum -a 256 "$runtime")
fi
if [[ ${digest%% *} != "$expected" ]]; then
  echo 'The blood-web runtime differs from the pinned upstream file.' >&2
  exit 1
fi

if [[ -e ../.git ]]; then
  unexpected=$(git -C .. ls-files --cached --others --exclude-standard -- \
    '*.js' '*.mjs' '*.cjs' '*.jsx' '*.ts' '*.tsx' '*.mts' '*.cts' '*.wasm' ":(exclude)blood/$runtime")
else
  unexpected=$(find .. \( -name node_modules -o -name .blood -o -name dist -o -name .rooms \) -prune -o \
    \( -name '*.js' -o -name '*.mjs' -o -name '*.cjs' -o -name '*.jsx' -o -name '*.ts' -o -name '*.tsx' \
       -o -name '*.mts' -o -name '*.cts' -o -name '*.wasm' \) ! -path "../blood/$runtime" -print)
fi
if [[ -n $unexpected ]]; then
  printf 'Unexpected script or binary in source tree\n%s\n' "$unexpected" >&2
  exit 1
fi
if grep -Ein '(^|[[:space:]])on[a-z]+[[:space:]]*=|javascript:|<script' web/index.html |
    grep -Fv '<script type="module" src="/blood-dom.min.js"></script>'; then
  echo 'Page must only load the upstream runtime.' >&2
  exit 1
fi

sources=(workspace.blood package.lock browser/*.blood catalog/*.blood checks/*.blood
  server/*.blood domain/*.blood messages/*.po web/index.html web/style.css flipx scripts/*.sh)
if LC_ALL=C grep -nHE '[[:blank:]]+$' "${sources[@]}"; then
  echo 'Remove trailing whitespace.' >&2
  exit 1
fi
for file in "${sources[@]}"; do
  if [[ -n $(tail -c 1 "$file") ]]; then echo "$file needs a final newline" >&2; exit 1; fi
done
for file in flipx scripts/*.sh; do bash -n "$file"; done
for token in primary on-primary background foreground surface surface-muted accent on-accent danger border input; do
  value=$(sed -n "s/^  $token: \"\\(#[0-9a-f]*\\)\"$/\\1/p" ../DESIGN.md)
  if [[ -z $value ]] || ! grep -Fq -- "--$token: $value;" web/style.css; then
    echo "Theme token $token differs from DESIGN.md" >&2
    exit 1
  fi
done
echo 'ok  Source format · design tokens · unmodified blood-web runtime · no handwritten scripts'
