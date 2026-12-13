# Design

## Context

See proposal.md - Why. The spreadsheet tool contains two near-identical `safeNumber(v)` helpers in `formulaParser.js` and `stats.js`. The stats.js copy adds a Date branch; the formulaParser copy does not. This is a pure refactor with no spec-level behavior change (`skip_specs: true`).

## Goals / Non-Goals

**Goals:**
- Consolidate `safeNumber` into a single shared module within `src/tools/spreadsheet/`.
- Use the stats.js behavior (including the Date branch) as canonical.
- Preserve exact behavior of all existing callers.

**Non-Goals:**
- No change to public function signatures or exported APIs.
- No broader shared-utils refactor outside the spreadsheet tool directory.
- No change to the spreadsheet tool's behavior.

## Decisions

**Decision: Create `src/tools/spreadsheet/util.js` as the shared home.**
- Rationale: The spreadsheet tool directory has no existing shared module. A dedicated `util.js` is the minimal, cohesive home for this helper and avoids a broader refactor. It has no dependencies, so there is no circular-import risk.
- Alternative considered: Keeping both copies — rejected (duplication with silent semantic drift). Placing the helper in a top-level shared util — rejected (over-scoped for a single-tool helper).

**Decision: Include the Date branch as canonical behavior.**
- Rationale: The stats.js copy is the more complete implementation. Formula values are not Dates, so adding the Date branch to formulaParser's coercion is behavior-preserving for its callers. Verified by existing formulaParser tests passing unchanged.

**Decision: Use ESM syntax.**
- Rationale: The project is ESM (`"type": "module"`), and both consuming modules use `export`/`import`.

## Risks / Trade-offs

- [Adding Date branch to formulaParser coercion] → Formula values are not Dates; existing formulaParser tests confirm no behavior change.
- [Circular import] → `util.js` has no imports, so no cycle is possible.
- [Behavior drift if a third copy appears] → The shared module is the single source of truth; future additions import from it.

## Migration Plan

No deployment or rollback concerns — pure code refactor. Tests must pass before merge.

## Open Questions

None.
