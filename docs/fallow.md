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

Run dead code and architecture with `pnpm exec vp run fallow:dead-code`, duplication
with `pnpm exec vp run fallow:dupes`, and health with `pnpm exec vp run fallow:health`.
`pnpm exec vp run ci:local` and pre-push generate coverage, then run the audit and full gate.
Native exit codes propagate: `0` passes, `1` blocks on findings, and `2` reports
an analyzer/configuration error.

Use `pnpm exec vp run fallow <command>` for other native commands instead of maintaining
one package script for every Fallow feature:

```bash
pnpm exec vp run fallow doctor
pnpm exec vp run fallow setup type-aware status
pnpm exec vp run fallow setup recommend
pnpm exec vp run fallow config show
pnpm exec vp run fallow project boundaries
pnpm exec vp run fallow audit --base origin/master --brief
pnpm exec vp run fallow dead-code --trace <file>:<export>
pnpm exec vp run fallow duplication --trace dup:<fingerprint>
pnpm exec vp run fallow health --hotspots --targets
pnpm exec vp run fallow project suppressions
pnpm exec vp run fallow fix --dry-run --format json --quiet > fallow-plan.json
# Review the preview before applying:
pnpm exec vp run fallow fix --plan fallow-plan.json --yes
```

`audit --brief` reports the audit verdict for review. Use plain `audit` to enforce it.
Both modes require complete type-aware evidence.
Run `pnpm exec vp run fallow setup agent install --harness codex --without guide --without mcp --without hooks`
after a version update to refresh the pointer-form skills, then check them with
`pnpm exec vp run fallow setup agent status`. The install updates skills only.

## CI and hooks

`.github/workflows/fallow.yml` retains the three required status-check names:

| Check | Responsibility |
| --- | --- |
| Test with coverage | Run the fast Vitest projects once and upload Istanbul coverage. |
| Fallow gate | Download coverage and run the dead-code, architecture, health and duplication gates. |
| Fallow PR review | Download coverage and run one native Action audit, including the sticky summary, Check Run, inline comments, and review guidance. |

The review workflow passes the exact CLI version from `package.json` to the Action.
The Action provisions the matching TypeScript companion when `typeAware.enabled` is set.
Local and gate runs use the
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

Fallow v4 represents v3 semantic matching with loose mode and explicit
normalization settings. The migration preserves the v3 file set, near-miss
detection, eight-line and 60-token floors, pairs, and ignored imports. It also
keeps v3's blocking rule severities where v4 defaults to warnings.

The changed-file audit reports clones in touched files and uses
`duplication.threshold: 6.08` for its verdict. A new clone below the ceiling
can warn. The standalone duplication pass enforces the same aggregate ceiling.
`duplication --fail-on-findings` would fail on any clone group.

### Reviewed clone exceptions

`duplication.ignoredClones` in `.fallowrc.json` is count-locked at **5** entries.
The v4 migration expanded the five matching fingerprints and retired the two
unmatched keys, `dup:33a7c5c4:2` and `dup:ec5a72c6:2`. The standalone report
confirmed five ignored groups.

Before changing an exception, run `pnpm exec vp run fallow duplication` and inspect
its group with `pnpm exec vp run fallow duplication --trace dup:<fingerprint>`.
Record why the specific pair is intentional. To add an entry, retire an obsolete
one in the same change. If an entry is retired without replacement, update the
count here. Re-run the standalone duplication pass and the changed-code audit
after either edit. Fingerprints and collision handles can change when the
report's group set changes. Keep the **6.08%** ceiling and use specific clone keys
for reviewed exceptions.

## Why keep standalone gates?

`fallow:full` runs dead code, architecture and health with
`--fail-on-findings` in one process, sharing the type-aware analysis. Its
standalone duplication pass enforces the percentage ceiling. The Action runs
the changed-file audit once using the shared configuration.

Upstream references: [CI setup](https://fallow.tools/docs/integrations/ci/),
[Action inputs](https://fallow.tools/docs/integrations/ci-github/),
[agent skills](https://fallow.tools/docs/integrations/agent-skills/), and
[configuration](https://fallow.tools/docs/configuration/overview/).
See [gate verification](fallow-zero-debt-proof.md) for regression probes.
