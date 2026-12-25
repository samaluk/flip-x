# Fallow quality gates

Flip-x pins Fallow and `fallow-type-aware` to the same version in `package.json`,
and the GitHub Action to the matching release commit SHA. Update all three together
when a release satisfies the workspace's supply-chain policy.
`.fallowrc.json` owns the shared policy: complete type-aware evidence, architecture
boundaries, reasoned suppressions, coverage, and `audit.gate: "all"`. Local
commands and CI inherit it.

## Commands

```bash
pnpm exec vp run test:coverage
pnpm exec vp run fallow:audit        # Changed-file gate against the detected base
pnpm exec vp run fallow:full         # Full-repository dead-code, duplication, and health gates
pnpm exec vp run fallow:staged       # Index-only gate against HEAD; used by hk
```

The three repository gates remain individually runnable as
`pnpm exec vp run fallow:dead-code`, `pnpm exec vp run fallow:dupes`, and `pnpm exec vp run fallow:health`.
`pnpm exec vp run ci:local` and pre-push generate coverage, then run the audit and full gate.
Native exit codes propagate: `0` passes, `1` blocks on findings, and `2` reports
an analyzer/configuration error.

Use `pnpm exec vp run fallow <command>` for other native commands instead of maintaining
one package script for every Fallow feature:

```bash
pnpm exec vp run fallow doctor
pnpm exec vp run fallow type-aware status
pnpm exec vp run fallow recommend
pnpm exec vp run fallow config
pnpm exec vp run fallow list --boundaries
pnpm exec vp run fallow review --base origin/master
pnpm exec vp run fallow dead-code --trace <file>:<export>
pnpm exec vp run fallow dupes --trace dup:<fingerprint>
pnpm exec vp run fallow health --hotspots --targets
pnpm exec vp run fallow suppressions
pnpm exec vp run fallow fix --dry-run
# Review the preview before applying:
pnpm exec vp run fallow fix --yes
```

`review` is advisory and always exits zero; `audit` is the blocking command.
Run `pnpm exec vp run fallow agent install --without guide --without mcp --without hooks`
after a version update to refresh the pointer-form skills, then check them with
`pnpm exec vp run fallow agent status`. This command updates skills only.

## CI and hooks

`.github/workflows/fallow.yml` retains the three required status-check names:

| Check | Responsibility |
| --- | --- |
| Test with coverage | Run the fast Vitest projects once and upload Istanbul coverage. |
| Fallow gate | Download coverage and run the three full-repository gates. |
| Fallow PR review | Download coverage and run one native Action audit, including the sticky summary, Check Run, inline comments, and review guidance. |

The Action reads the CLI version from `package.json` and provisions its matching
TypeScript companion from `typeAware.enabled`. Local and gate runs use the
matching `fallow-type-aware` devDependency instead. Coverage comes from
`health.coverage`; both consumers rebase its absolute paths using the producing
job's checkout root. The review job exposes the Action's globally installed and
verified CLI via `npm root -g` rather than shadowing it with the pnpm-local shim
or relying on the runner's npm-prefix configuration. Renovate groups by the
target major, minor, and patch numbers, so the `v`-prefixed Action tag matches
the npm versions. Each group waits for all three updates to the same release.

The Action receives an explicit audit base SHA with `auto-changed-since: false`.
Its automatic mode also supplies a line-diff filter, which would narrow the
`all` gate to edited hunks. Explicit file scoping preserves the local gate's
behavior while native renderers place review comments on eligible diff lines.

The full gate runs on every PR and push to master/main, including dependency
updates. A separate version-drift workflow would repeat the same tests and
gates, so none is needed.

`hk` remains the only hook manager. Pre-commit runs `pnpm exec vp run fallow:staged`, which
checks the Git index against HEAD in a disposable checkout. Fallow 3.50.0's
native `--staged` mode symlinks dependencies outside the snapshot, where the
type-aware checker cannot read them. The wrapper hard-links the installed
dependency files inside the snapshot instead, without changing any gates.
A snapshot-local ignore rule keeps those files out of the changed-file set,
even if the staged root `.gitignore` exposes them.
Return to native `--staged` once it passes the staged probes in
[`fallow-zero-debt-proof.md`](fallow-zero-debt-proof.md) with complete type-aware evidence.

The wrapper uses the checkout's absolute coverage path and root to map Vitest
coverage onto the snapshot; run `pnpm exec vp run test:coverage` first when that file is
missing. The audit checks whole changed files, including pre-existing findings
in them. Pre-push fetches the current base, generates coverage, and runs both
the changed-file audit and the repository gates.

Running `pnpm exec vp run fallow:staged` directly reads the index, not the working tree:
unstaged and untracked edits do not affect its verdict. Use `hk run pre-commit`
to exercise the entire hook.

## Project-specific configuration

Next.js entries, the Worker's entry and the `.next` exclusion come from native discovery.
Modules that a bundler, Tear or a child process loads by path need manual entries, as does
the custom `shared/i18n/request.ts` path.
Generated-code findings, external UI primitive exports, generated locale imports,
and tooling-only dependencies retain their narrow exceptions.

Type-aware analysis requires complete evidence across `tsconfig.json`,
`tsconfig.tests.json`, and `worker/tsconfig.json`. Fallow discovers API entry
points from TypeScript path mappings that match the package name. The `flip-x`
mapping selects `game/protocol/match-protocol.ts`, the messages between players and
the match Worker. Nothing imports that name. Without it, the health gate fails because it
finds no public API to measure. The other two configs inherit the mapping.

Indexing an `any` value also fails the dead-code gate, because the access could reach any
method. `fallow dead-code --format json` names the methods under
`_meta.type_aware.candidate_decisions`.

Architecture boundaries cover the logic, engine, protocol, application, worker, shared, UI,
and test zones, with `requireAllFiles` enabled.

Health uses Fallow's defaults: cyclomatic `20`, cognitive `15`, CRAP `30`, and
unit size `60`. Exact, reasoned per-function overrides remain in the config.
Istanbul coverage supplies CRAP scoring; structural coverage gaps stay advisory.

Duplication retains semantic mode, near-miss detection, eight-line/60-token
floors, pairs, and ignored imports. Reviewed `ignoredClones` entries and the
existing `6.08%` ceiling remain unchanged. That ceiling is an aggregate guard,
not a claim of zero clone debt or an exact current measurement. The changed-file
`audit` reports clones in touched files and also uses the configured percentage
to decide whether duplication warns or fails. A new clone below the ceiling can
therefore warn without failing; `gate: all` does not change that threshold.
Since Fallow 3.32, `dupes --fail-on-issues` fails on any clone group, so the
`fallow:dupes` script relies on `duplicates.threshold: 6.08` in the config
instead of demanding zero clones. The **6.08%** ceiling is a policy to revisit
later, not a target to raise automatically or a claim that clone debt is gone.

### Reviewed clone exceptions

`duplicates.ignoredClones` in `.fallowrc.json` is count-locked at **7** entries.
The create/join player-name message clone is shared now, so its `c4c437ca`
exception is retired; the settings editor split also retires its size override.
The player-lane card-shell refactor retires `776beb96` by parameterizing the
visual state tests, along with its card and lane health overrides.
Before adding an exception, run `pnpm exec vp run fallow dupes` and inspect its group with
`pnpm exec vp run fallow dupes --trace dup:<fingerprint>`. Record why the specific pair is
intentional; do not add a blanket pattern or raise the ceiling. To add an entry,
remove an obsolete one in the same change so the count stays 7. To remove an
entry without replacement, tighten the count lock and update this documentation
in the same change. Re-run `pnpm exec vp run fallow:dupes` and
the changed-code audit after either edit; fingerprints and group ordering can
shift when the ignored list changes. Do not use `--save-baseline` as a substitute.

The target-action/Flip Three operation and named replay outcomes remove their
unsuppressed rule and fixture clones. None of the nine reviewed clone exceptions
match those files, so this change does not alter the count lock or add an
exception.

Fallow 3.23 replaced old numeric collision handles with report-scoped `-rN`
handles ordered by canonical fragments and locations. Those handles can still
change with the report's group set, so this setup does not replace the ceiling
with a newly generated suppression list. Existing reviewed patterns include
Effect error classes, UI primitives, CSS tokens, and test
fixtures. Review a group with `dupes --trace` before changing its exception.

## Why keep standalone gates?

The [3.27 release](https://github.com/fallow-rs/fallow/releases/tag/v3.27.0)
propagates native gate outcomes through the Action. Its combined command still
reports the duplication threshold as **not enforced**, so bare `fallow` cannot
replace `fallow:full`. Keep `dupes` as a standalone gate and let the Action own
the changed-code audit once. `fallow:full` runs dead code and health in one process,
which builds the type-aware program once instead of twice.

Upstream references: [CI setup](https://fallow.tools/docs/integrations/ci/),
[Action inputs](https://fallow.tools/docs/integrations/ci-github/),
[agent skills](https://fallow.tools/docs/integrations/agent-skills/), and
[configuration](https://fallow.tools/docs/configuration/overview/).
See [gate verification](fallow-zero-debt-proof.md) for regression probes.
