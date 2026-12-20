# Proposal

## Why

The `review-code` skill's `references/phase-protocol.md` performs source-directory discovery via `find . -maxdepth 2 -type d` in two places (Phase 0 step 3 enumeration and step 6 state-file save). This discovery does not exclude `.venv`, `.venv-filter`, or `.husky`, so these virtualenv/tooling directories are audited as source directories in the madz project. Virtualenv `bin` directories and git hook directories contain generated scripts (e.g., `.venv/bin/activate_this.py`, `.venv-filter/bin/activate_this.py`, `.husky/_/husky.sh`) that are not project source and should be excluded, just like `node_modules`, `dist`, `build`, etc. Auditing them produces spurious findings and wastes the audit.

## What Changes

- Add `! -path './.venv*'` to both `find . -maxdepth 2 -type d` invocations in `review-code/references/phase-protocol.md`.
- Add `! -path './.venv-filter*'` to both invocations.
- Add `! -path './.husky*'` to both invocations.
- No changes to the per-directory file enumeration (Directory Processing step 2), the audit engine, or any other skill.

## Capabilities

### New Capabilities

None. This is a docs/tooling change with no spec-level behavior change.

### Modified Capabilities

None.

## Non-goals

- No change to the per-directory file enumeration in Directory Processing step 2.
- No change to the review-code `SKILL.md` or the audit engine.
- No general `! -path './.*'` exclusion (would exclude legitimate dot-directories).

## Impact

- `review-code/references/phase-protocol.md` — the only file modified.
- No runtime code, APIs, or dependencies affected.
