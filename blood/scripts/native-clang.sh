#!/bin/sh
set -eu
exec "$FLIPX_NATIVE_CLANG" --no-default-config --sysroot=/ "$@"
