#!/usr/bin/env bash
set -euo pipefail

if [[ $(uname -sm) != "Linux x86_64" ]]; then
    echo 'The pinned sqld test binary requires Linux x86_64.' >&2
    exit 1
fi

: "${1:?usage: scripts/with-sqld.sh command [args...]}"
dir=$(mktemp -d)
pid=
trap '
    if [[ -n "$pid" ]]; then
        kill "$pid" 2>/dev/null || true
        wait "$pid" || true
    fi
    rm -rf -- "$dir"
' EXIT
trap 'exit 1' HUP INT TERM

release=https://github.com/tursodatabase/libsql/releases/download/libsql-server-v0.24.32
asset=libsql-server-x86_64-unknown-linux-gnu
digest=71720fc8648c19efef416efebd47145ef59b62e198770533530a858e1336879f
curl -q --proto '=https' -fsSL --retry 3 --max-time 90 "$release/$asset.tar.xz" -o "$dir/archive"
printf '%s  %s\n' "$digest" "$dir/archive" | sha256sum --check --quiet
tar --no-same-owner -xJf "$dir/archive" -C "$dir" --strip-components=1 "$asset/sqld"

env -i "$dir/sqld" --no-welcome --disable-metrics --db-path "$dir/data" \
    --http-listen-addr 127.0.0.1:0 >"$dir/log" 2>&1 &
pid=$!
for _ in {1..100}; do
    kill -0 "$pid" 2>/dev/null || break
    port=$(ss -Hltnp | awk -v pid="$pid" 'index($0, "pid=" pid ",") && $4 ~ /^127\.0\.0\.1:/ {split($4, a, ":"); print a[2]}')
    if [[ $port =~ ^[0-9]+$ ]] && curl -q --noproxy '*' -fs --max-time 1 "http://127.0.0.1:$port/health" >/dev/null; then
        BLOOD_LIBSQL_PORT=$port "$@"
        exit
    fi
    sleep 0.05
done
cat "$dir/log" >&2
exit 1
