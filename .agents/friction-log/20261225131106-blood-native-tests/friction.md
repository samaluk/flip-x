---
title: 'Blood native tests pick inactive Clang and LLD shims'
severity: 'minor'
target: 'anomalyco/blood'
---

## What happened

On Debian with mise shims on PATH, `pnpm exec vp run engine:test` completed Blood 0.0.22 package verification and type checking, then refused both native tests. The selected `clang-23` and then `ld.lld` were inactive mise shims. Exposing the installed conda-forge binaries fixed discovery, but their default sysroot still failed to link `/lib64/libm.so.6` on Debian.

## Verified workaround

Put the native LLD executable on PATH and set `BLOOD_CC` to a host Clang executable. With conda-forge Clang on this Debian host, a wrapper calling Clang with `--no-default-config --target=x86_64-linux-gnu --gcc-toolchain=/usr` used the system libraries and both Blood rule tests passed. The WASM build already supplies a separate compiler and linker from the pinned WASI SDK.
