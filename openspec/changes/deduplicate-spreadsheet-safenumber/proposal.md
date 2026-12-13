# Proposal

## Why

`safeNumber(v)` is defined twice in the spreadsheet tool with near-identical bodies: `src/tools/spreadsheet/formulaParser.js` and `src/tools/spreadsheet/stats.js`. Two copies of the same numeric-coercion helper within one tool directory create silent semantic drift risk. The stats.js copy adds a Date branch; the formulaParser copy does not. One shared util removes the drift risk.

## What Changes

- Extract a single canonical `safeNumber(v)` into a new shared module `src/tools/spreadsheet/util.js`, including the Date branch (returns epoch millis) as the canonical behavior.
- Remove the local `safeNumber` definitions from both `formulaParser.js` and `stats.js`.
- Import the shared helper in both modules.
- Add unit tests for the shared helper in `tests/unit/tools/spreadsheet/util.test.js`.
- Verify formulaParser's callers are unaffected by the Date branch (formula values should not be Dates).

## Capabilities

### New Capabilities

None. This is a pure refactor — no spec-level behavior changes. `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Non-goals

- No change to the public behavior of `formulaParser` or `stats`.
- No broader shared-utils refactor outside the spreadsheet tool directory.
- No change to the spreadsheet tool's public API or function signatures.

## Impact

- `src/tools/spreadsheet/util.js` (new) — exports `safeNumber(v)`.
- `src/tools/spreadsheet/formulaParser.js` — remove local `safeNumber`, import from `./util.js`.
- `src/tools/spreadsheet/stats.js` — remove local `safeNumber`, import from `./util.js`.
- `tests/unit/tools/spreadsheet/util.test.js` (new) — unit tests for the shared helper.
