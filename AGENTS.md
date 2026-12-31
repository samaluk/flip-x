# AGENTS.md

Read [README.md](README.md) for local setup, [the repository map](docs/repo-layout.md)
for package boundaries and [the game rules](docs/game-rules.md) for gameplay.

- Use [.agents/skills/blood/](.agents/skills/blood/). Refresh with `./blood/flipx sync-skill`.
  Require `./blood/flipx check-skill` to pass before approving a Blood upgrade.
- Keep game rules and permissions in [blood/domain](blood/domain/).
- Read [DESIGN.md](DESIGN.md) before editing UI. Preserve the tokens, card art,
  keyboard navigation and both translations.
- Plan self-contained commits before substantial edits. Include regression tests
  and required generated files with each behavior change.
- Run the narrowest meaningful check first, then [verify](docs/testing.md).
- Never deploy or contact production unless explicitly asked.

Before substantial work run `pnpx frog list`. Log unresolved project friction
with `pnpx frog log` and commit it with the change. See the
[learning loop](docs/agents/learning-loop.md).
