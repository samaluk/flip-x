# AGENTS.md

Read [README.md](README.md) for build commands, [docs/repo-layout.md](docs/repo-layout.md)
for boundaries and [docs/game-rules.md](docs/game-rules.md) for gameplay.

- Keep gameplay and permission checks in [game/engine/rules](game/engine/rules).
- Read [DESIGN.md](DESIGN.md) before editing UI. Preserve the design tokens, card art,
  accessibility and translated messages.
- Before non-trivial edits, plan a sequence of self-contained commits. Include tests
  and required generated changes with each behavior.
- Run the narrowest meaningful check first, then broaden with [the verification suite](docs/testing.md).
- Never deploy or contact production unless explicitly asked.

Before substantial work run `pnpx frog list`. Log unresolved friction with
`pnpx frog log` and commit the entry alongside the change. See
[the learning loop](docs/agents/learning-loop.md).
