#!/usr/bin/env bash

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RULES="$ROOT/game/engine/rules"

if ! command -v mise >/dev/null; then
  printf 'mise is required: https://mise.jdx.dev\n' >&2
  exit 1
fi

TOOLCHAIN="$ROOT/game/engine/toolchain"
export MISE_DATA_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/flip-x/engine-toolchain"
export MISE_CONFIG_DIR="$MISE_DATA_DIR/config"
export MISE_SYSTEM_CONFIG_DIR="$MISE_DATA_DIR/config"
export MISE_IGNORED_CONFIG_PATHS="$HOME/.config/mise:$ROOT/mise.toml"
export MISE_TRUSTED_CONFIG_PATHS="$TOOLCHAIN"
export MISE_LOCKED=1

cd "$TOOLCHAIN"
mise install --quiet
BLOOD="$(mise where github:anomalyco/blood)/blood"
WASI_BIN="$(mise where github:WebAssembly/wasi-sdk)/bin"

cd "$RULES"
"$BLOOD" pkg fetch
case "${1:-}" in
  build)
    WASM="$(mktemp -d)/flipx.wasm"
    trap 'rm -rf "$(dirname "$WASM")"' EXIT
    BLOOD_CC="$WASI_BIN/clang" BLOOD_WASM_LD="$WASI_BIN/wasm-ld" \
      "$BLOOD" build flipx.root --emit cdylib --opt z --target wasm32-unknown-unknown -o "$WASM"
    node "$ROOT/scripts/embed-engine.mjs" "$WASM"
    ;;
  test)
    "$BLOOD" check
    "$BLOOD" test
    ;;
  *)
    printf 'Usage: %s build|test\n' "$0" >&2
    exit 1
    ;;
esac
