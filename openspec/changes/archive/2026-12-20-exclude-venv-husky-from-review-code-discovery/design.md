# Design

## Context

See proposal.md — Why. The `review-code` skill's source-directory discovery in `references/phase-protocol.md` uses `find . -maxdepth 2 -type d` with a set of `! -path` exclusions. The madz project contains `.venv`, `.venv-filter`, and `.husky` directories whose generated scripts are not project source. This change adds three exclusion patterns to both `find` invocations in that file.

## Goals / Non-Goals

**Goals:**
- Exclude `.venv`, `.venv-filter`, and `.husky` from the top-level source-directory discovery in `phase-protocol.md`.
- Apply the exclusions to both the Phase 0 step 3 enumeration and the step 6 state-file save.

**Non-Goals:**
- No change to the per-directory file enumeration (Directory Processing step 2).
- No change to the audit engine, rule catalogs, or scoring.
- No general `! -path './.*'` exclusion.

## Decisions

- **Add three explicit patterns** (`./.venv*`, `./.venv-filter*`, `./.husky*`) rather than a single broad `./.*`. The issue explicitly requests all three even though `./.venv*` already matches `.venv-filter`; including both is more robust and self-documenting. A general `./.*` was rejected as too broad (would exclude legitimate dot-directories).
- **Place the new patterns among the existing `! -path` exclusions** (after `! -path './.github*'`), preserving the `-type d | sort | while read dir` pipeline structure exactly.
- **Set `skip_specs: true`** in `.openspec.yaml`: this is a docs/tooling change with no spec-level behavior change, so no spec deltas are warranted.

## Risks / Trade-offs

- [Pattern overlap] `./.venv*` also matches `.venv-filter` → Mitigation: include both patterns explicitly per the issue; the overlap is harmless (idempotent exclusion).
- [Missed future dirs] New tooling dirs may appear later → Mitigation: out of scope; the issue's alternatives rejected a general `./.*` for this reason.

## Migration Plan

None — docs-only change. No deployment or rollback required.
