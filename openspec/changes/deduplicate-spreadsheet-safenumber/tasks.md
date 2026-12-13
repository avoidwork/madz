# Tasks

## 1. Shared Helper

- [ ] 1.1 Create `src/tools/spreadsheet/util.js` exporting `safeNumber(v)` with the canonical implementation (number passthrough, numeric-string coercion via `Number(v)` with NaN→0, Date→epoch millis, else 0) and verify the module loads via `node -e "import('./src/tools/spreadsheet/util.js').then(m => console.log(typeof m.safeNumber))"`
- [ ] 1.2 Add unit tests in `tests/unit/tools/spreadsheet/util.test.js` covering number passthrough, numeric string, non-numeric string yields 0, Date yields epoch millis, null/undefined/boolean yield 0, and edge cases (empty string, whitespace string, Infinity, NaN) and verify `node --test tests/unit/tools/spreadsheet/util.test.js` passes

## 2. Refactor Callers

- [ ] 2.1 Remove the local `safeNumber` definition from `src/tools/spreadsheet/formulaParser.js` and import it from `./util.js`, then verify `node --test tests/unit/tools/spreadsheet/formulaParser.test.js` passes
- [ ] 2.2 Remove the local `safeNumber` definition from `src/tools/spreadsheet/stats.js` and import it from `./util.js`, then verify `node --test tests/unit/tools/spreadsheet/stats.test.js` passes

## 3. Integration Verification

- [ ] 3.1 Run the full spreadsheet test suite (`node --test tests/unit/tools/spreadsheet/`) and verify all tests pass
- [ ] 3.2 Run `npm run lint` and verify no lint errors

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
