# Design

## Context

See proposal.md - Why. The `safeNumber(v)` helper is duplicated in `src/tools/spreadsheet/formulaParser.js` (line 447) and `src/tools/spreadsheet/stats.js` (line 231). The stats.js copy adds a Date branch that formulaParser's copy lacks. This is a pure internal refactor with no spec-level behavior change (`skip_specs: true`).

## Goals / Non-Goals

**Goals:**
- Extract a single canonical `safeNumber(v)` into a shared spreadsheet utility module.
- Make the Date branch (`v instanceof Date` → `v.getTime()`) canonical behavior.
- Keep formulaParser's callers unaffected except for the intended Date handling.
- Add unit tests for the shared helper.

**Non-Goals:**
- No change to the public spreadsheet tool API or registered behavior.
- No change to `spreadsheet.js`, `csv.js`, `pivot.js`, or the tool registry.

## Decisions

**Decision: Create `src/tools/spreadsheet/util.js` as the shared module.**
- Rationale: The spreadsheet directory already uses a module-per-file structure (csv.js, pivot.js, stats.js, formulaParser.js). A `util.js` is the natural home for a shared internal helper. It is not re-exported from `index.js` since it is an internal utility, not a public tool.
- Alternative considered: placing the helper in `src/shared/`. Rejected because the helper is spreadsheet-specific and belongs with its consumers.

**Decision: Canonical implementation includes the Date branch.**
- Rationale: The issue explicitly requests the Date branch as canonical behavior. The stats.js copy is the more complete implementation. The Date branch is a strict superset of formulaParser's behavior — for non-Date inputs the two implementations are identical.
- Alternative considered: keeping formulaParser's Date-less behavior. Rejected because the issue specifies the Date branch as canonical.

**Decision: formulaParser imports the shared helper rather than keeping its own copy.**
- Rationale: Eliminates the duplication entirely. Verified via the existing formulaParser test suite that no test passes a Date into arithmetic or built-in functions, so the Date branch does not affect existing formulaParser behavior.

## Risks / Trade-offs

- [formulaParser now returns epoch millis for Date inputs, previously 0] → Verified no existing formulaParser test passes a Date into arithmetic; this is the intended canonical behavior per the issue.
- [New shared module must be covered by tests] → Add `tests/unit/tools/spreadsheet/util.test.js` covering all documented cases (number, numeric string, non-numeric string, Date, null/undefined/boolean, empty string, whitespace, Infinity, NaN).

## Migration Plan

No deployment or rollback concerns — this is a source-level refactor shipped via the normal PR flow. Existing behavior is preserved for all non-Date inputs.

## Open Questions

None.
