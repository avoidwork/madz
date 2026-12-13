# Proposal

## Why

The `safeNumber(v)` helper is defined twice in the spreadsheet tool with near-identical bodies: `src/tools/spreadsheet/formulaParser.js` (line 447) and `src/tools/spreadsheet/stats.js` (line 231). The stats.js copy adds a Date branch (`if (v instanceof Date) return v.getTime();`) that the formulaParser copy lacks, so the two implementations have diverged. This duplication violates the project's DRY principle (AGENTS.md §1.4) and risks further divergence.

## What Changes

- Create a shared `safeNumber(v)` in a new `src/tools/spreadsheet/util.js` module, with the Date branch as canonical behavior.
- Remove the local `safeNumber` definitions from `formulaParser.js` and `stats.js`.
- Update both modules to import the shared helper from `./util.js`.
- Add unit tests for the shared helper in `tests/unit/tools/spreadsheet/util.test.js`.
- No behavior change to formulaParser's numeric semantics beyond the canonical Date handling; no change to public tool behavior.

## Capabilities

### New Capabilities

None. This is a pure internal refactor with no spec-level behavior change.

### Modified Capabilities

None. No existing capability's requirements change.

This change is a pure refactor (deduplicating an internal helper with no behavior change), so `skip_specs: true` is set in `.openspec.yaml`.

## Impact

- `src/tools/spreadsheet/formulaParser.js` — remove local `safeNumber`, import from `./util.js`.
- `src/tools/spreadsheet/stats.js` — remove local `safeNumber`, import from `./util.js`.
- New: `src/tools/spreadsheet/util.js` — shared `safeNumber`.
- New: `tests/unit/tools/spreadsheet/util.test.js` — unit tests for the shared helper.
- No changes to `spreadsheet.js`, `csv.js`, `pivot.js`, or the tool registry.

## Non-goals

- No change to the public spreadsheet tool API or its registered behavior.
- No change to `spreadsheet.js`, `csv.js`, `pivot.js`, or any other tool.
- No change to the `spreadsheet-computation` spec requirements.
