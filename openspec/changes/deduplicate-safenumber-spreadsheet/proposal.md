# Proposal

## Why

The `safeNumber(v)` numeric-coercion helper is defined twice within the spreadsheet tool directory with near-identical bodies: `src/tools/spreadsheet/formulaParser.js` (line 447) and `src/tools/spreadsheet/stats.js` (line 231). The stats.js copy adds a Date branch that the formulaParser copy lacks. Two copies of the same helper create silent drift risk — a future change to one would not propagate to the other.

## What Changes

- Create a single shared module `src/tools/spreadsheet/util.js` exporting `safeNumber(v)`.
- The canonical implementation includes the Date branch (`if (v instanceof Date) return v.getTime();`), taken from stats.js.
- Remove the local `safeNumber` definition from `src/tools/spreadsheet/formulaParser.js` and import the shared one.
- Remove the local `safeNumber` definition from `src/tools/spreadsheet/stats.js` and import the shared one.
- No behavioral change. Formula values passed to `safeNumber` in formulaParser are never `Date` instances, so the added Date branch does not alter formulaParser behavior.

## Capabilities

### New Capabilities

None. This is a pure refactor with no spec-level behavior change. `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None. No existing spec requirements change.

## Impact

- `src/tools/spreadsheet/util.js` — new shared module.
- `src/tools/spreadsheet/formulaParser.js` — remove local `safeNumber`, import shared.
- `src/tools/spreadsheet/stats.js` — remove local `safeNumber`, import shared.
- No new dependencies. No change to the public API surface of `spreadsheet.js`.

## Non-goals

- No changes to spreadsheet behavior or the public API surface.
- No changes to other tools or modules outside `src/tools/spreadsheet/`.
- No new dependencies.
