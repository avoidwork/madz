# Tasks

## 1. Shared Utility

- [ ] 1.1 Create `src/tools/spreadsheet/util.js` exporting a single `safeNumber(v)` with canonical behavior (number passthrough, numeric string, non-numeric string → 0, Date → `v.getTime()`, null/undefined/boolean/other → 0) and verify the module loads and exports the function.

## 2. Refactor Consumers

- [ ] 2.1 Remove the local `safeNumber` from `src/tools/spreadsheet/formulaParser.js` and import it from `./util.js`; verify `formulaParser.test.js` passes unchanged.
- [ ] 2.2 Remove the local `safeNumber` from `src/tools/spreadsheet/stats.js` and import it from `./util.js`; verify `stats.test.js` passes unchanged.

## 3. Tests

- [ ] 3.1 Add `tests/unit/tools/spreadsheet/util.test.js` covering number passthrough, numeric string, non-numeric string → 0, Date → epoch millis, null/undefined/boolean → 0, empty string → 0, whitespace → 0, Infinity, and NaN; verify the test file passes.
- [ ] 3.2 Run `npm run lint` and verify it passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
