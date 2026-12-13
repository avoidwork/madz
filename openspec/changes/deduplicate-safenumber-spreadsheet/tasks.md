# Tasks

## 1. Create shared util module

- [ ] 1.1 Create `src/tools/spreadsheet/util.js` exporting `safeNumber(v)` with the Date branch (number passthrough, numeric string, non-numeric string -> 0, Date -> epoch millis, else 0) and verify the module exports the function.

## 2. Refactor callers to use shared util

- [ ] 2.1 Update `src/tools/spreadsheet/formulaParser.js` to import `safeNumber` from `./util.js` and remove the local definition; verify the file imports the shared function and no longer defines it locally.
- [ ] 2.2 Update `src/tools/spreadsheet/stats.js` to import `safeNumber` from `./util.js` and remove the local definition; verify the file imports the shared function and no longer defines it locally.

## 3. Verify no regression

- [ ] 3.1 Run `npm run test` and verify all spreadsheet tests (formulaParser, stats, spreadsheet, csv, pivot) pass unchanged.
- [ ] 3.2 Run `npm run lint` and verify no lint errors.
