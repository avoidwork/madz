# Tasks

## 1. Shared Utility Module

- [ ] 1.1 Create `src/tools/xlsx/zipUtil.js` exporting `findSheetXml(zipContent, sheetId)` using the single-pattern version, and verify the module exports the function (import check)
- [ ] 1.2 Add unit tests in `tests/unit/tools/zipUtil.test.js` covering sheet present returns content and sheet absent returns null, and verify `node --test tests/unit/tools/zipUtil.test.js` passes

## 2. Refactor Consumers

- [ ] 2.1 Update `src/tools/xlsx/xlsxJson.js` to import `findSheetXml` from `zipUtil.js` and remove its local copy, and verify `node --test tests/unit/tools/xlsxJson.test.js` passes
- [ ] 2.2 Update `src/tools/xlsx/xlsxParser.js` to import `findSheetXml` from `zipUtil.js` and remove its local copy (including the duplicate pattern entry), and verify `node --test tests/unit/tools/xlsxParser.test.js` passes

## 3. Verification

- [ ] 3.1 Run the full test suite (`npm run test`) and verify all tests pass
- [ ] 3.2 Run lint (`npm run lint`) and verify no lint errors
