#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

# Exercise the launcher's EXIT trap without a browser, socket or server.
sandbox=$(mktemp -d)
trap 'rm -rf -- "$sandbox"' EXIT
mkdir "$sandbox"/{scripts,dist,profiles,bin}
cp chromium.sh "$sandbox/scripts/"
cd "$sandbox"
cat >bin/google-chrome <<'EOF'
#!/usr/bin/env bash
for arg in "$@"; do
  if [[ $arg == --user-data-dir=* ]]; then
    touch "$TMPDIR/SingletonCookie"
    printf '1234\n/devtools/browser/test\n' >"${arg#*=}/DevToolsActivePort"
    exec sleep 10
  fi
done
exit 1
EOF
cat >bin/rm <<'EOF'
#!/usr/bin/env bash
set -eu
# Leave a late file in Default on the first removal, or on every removal.
dir=${!#}/Default
if [[ ! -d $dir || $BUSY == always ]]; then
  mkdir -p "$dir"
  touch "$dir/Network Persistent State.tmp"
  exec rmdir "$dir"
fi
exec /bin/rm "$@"
EOF
cat >dist/checks <<'EOF'
#!/bin/sh
exit "$CHECK_STATUS"
EOF
chmod +x bin/* dist/checks

run_launcher() {
  local status=0
  LC_ALL=C PATH="$sandbox/bin:$PATH" TMPDIR="$sandbox/profiles" CHROMIUM=google-chrome \
    BUSY="$1" CHECK_STATUS="$2" scripts/chromium.sh visual >log 2>&1 || status=$?
  if [[ $status != "$3" ]]; then
    cat log >&2
    echo "Profile busy $1, check status $2. Expected exit $3, got $status." >&2
    exit 1
  fi
}

run_launcher once 0 0
run_launcher once 42 42
if [[ -n $(ls -A profiles) ]]; then
  echo 'Chromium left temporary files after a late write.' >&2
  exit 1
fi
run_launcher always 0 1
grep -q 'Directory not empty' log || { echo 'Missing profile removal diagnostic.' >&2; exit 1; }
echo 'ok  Chromium profile cleanup · late write · original check status · persistent failure'
