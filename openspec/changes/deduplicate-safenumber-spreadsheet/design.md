# Design

## Context

See proposal.md - Why. The `safeNumber(v)` helper is duplicated in `src/tools/spreadsheet/formulaParser.js` and `src/tools/spreadsheet/stats.js`. This is a single-module, pure refactor within the spreadsheet tool directory.

## Goals / Non-Goals

**Goals:**
- Consolidate `safeNumber` into one shared module.
- Preserve exact numeric behavior for all existing callers.

**Non-Goals:**
- No behavioral change to spreadsheet computation.
- No changes outside `src/tools/spreadsheet/`.

## Decisions

**Decision: Create `src/tools/spreadsheet/util.js` as the shared module.**
- Rationale: The spreadsheet directory has no existing shared util module. A dedicated `util.js` is the minimal, conventional home for a shared helper, and avoids coupling to either `formulaParser.js` or `stats.js`.
- Alternative considered: Export `safeNumber` from `stats.js` and import it into `formulaParser.js`. Rejected — this creates an awkward dependency from the formula parser onto the stats module, and couples unrelated concerns.

**Decision: Use the stats.js version (with the Date branch) as canonical.**
- Rationale: It is the more complete implementation. Formula values passed to `safeNumber` in `formulaParser.js` are never `Date` instances, so adding the Date branch does not change formulaParser behavior. Existing tests confirm no regression.

**Decision: `util.js` must not import from `formulaParser.js` or `stats.js`.**
- Rationale: Prevents circular imports. `util.js` is a leaf module with no dependencies.

## Risks / Trade-offs

- [Date branch alters formulaParser behavior] → Mitigation: Formula values are never `Date` instances; existing formulaParser tests confirm no regression.
- [Circular import] → Mitigation: `util.js` is a leaf module with no imports from the spreadsheet modules.
