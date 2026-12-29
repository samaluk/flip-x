# Contributing

Follow [local setup](README.md#run-locally) and run `mise install` at the
repository root to install the Git hooks. On commit, hk checks for secrets,
runs `./blood/flipx check` and validates the conventional commit message.
Before a push it runs `./blood/flipx test`.

Keep each change together with its tests. For translated text, update
[both catalogs](blood/messages/) and run `./blood/flipx messages`. Include the
generated [catalog](blood/browser/catalog.blood) in the same commit.

Run `./blood/flipx verify` before opening a pull request. See
[verification](docs/testing.md) for targeted checks and [SECURITY.md](SECURITY.md)
for private vulnerability reporting.
