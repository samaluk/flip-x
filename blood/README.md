# Flip-X in Blood

Run `./blood/flipx verify` from the repository root with mise, Clang 16+ and LLD installed.
Use `./blood/flipx check` for type checking and lint or `./blood/flipx test` for native tests.
The runner installs the locked Blood compiler and verifies the dependency lock.
Set `BLOOD_CC` to the host Clang executable if it is outside your PATH.

The `flipx` package in `domain/` has no runtime dependencies or IO capabilities.
It carries forward the pure rules and invariant tests from `game/engine/rules/`.
This workspace builds independently so the existing match Worker and its generated
engine remain reproducible while the new app is developed.
