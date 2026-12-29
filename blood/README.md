# Flip-X in Blood

Run `./blood/flipx verify` from the repository root with mise, Clang 16+ and LLD installed.
Use `./blood/flipx check` for type checking and lint or `./blood/flipx test` for native tests.
The runner installs the locked Blood compiler and verifies the dependency lock.
Set `BLOOD_CC` to the host Clang executable if it is outside your PATH.

The `flipx` package in `domain/` has no runtime dependencies or IO capabilities.
It carries forward the pure rules and invariant tests from `game/engine/rules/`.
This workspace builds independently so the existing match Worker and its generated
engine remain reproducible while the new app is developed.

Keep each `Room` private. It contains the deck, seat identities and unexpired receipts.
Call `Room.decide` with a session, submission, time in milliseconds and shuffle seed.
Persist the returned room as one value before acknowledging a move. Validate decoded
rooms with `Room.valid` and send each viewer only their own `Room.snapshot`.
The snapshot exposes the actions allowed at that seat. The same rules check the
actual submission even if the client sends a different command.
