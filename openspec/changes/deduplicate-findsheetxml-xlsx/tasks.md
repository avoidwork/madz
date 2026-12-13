# Tasks

## 1. Shared Utility Module

- [ ] 1.1 Create `src/tools/xlsx/zipUtil.js` exporting `findSheetXml(zipContent, sheetId)` using the single-pattern lookup (`xl/worksheets/sheet${sheetId}.xml`), returning content when present and `null` otherwise. Verify the module imports cleanly and the function is exported.
- [ ] 1.2 Add unit tests in `tests/unit/tools/zipUtil.test.js` covering: sheet present returns content; sheet absent returns null; nonexistent sheetId; and a zip map containing extra worksheet variants. Verify `node --test tests/unit/tools/zipUtil.test.js` passes.

## 2. Update Callers

- [ ] 2.1 Update `src/tools/xlsx/xlsxJson.js` to import `findSheetXml` from `./zipUtil.js` and remove its local definition. Verify `node --test tests/unit/tools/xlsxJson.test.js` passes unchanged.
- [ ] 2.2 Update `src/tools/xlsx/xlsxParser.js` to import `findSheetXml` from `./zipUtil.js` and remove its local definition (including the duplicate pattern entry). Verify `node --test tests/unit/tools/xlsxParser.test.js` passes unchanged.

## 3. Verification

- [ ] 3.1 Run `npm run lint` and verify it passes.
- [ ] 3.2 Run the xlsx-related tests and verify all pass.
