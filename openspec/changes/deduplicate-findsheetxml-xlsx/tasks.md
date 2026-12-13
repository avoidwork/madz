# Tasks

## 1. Shared helper extraction

- [ ] 1.1 Create `src/tools/xlsx/zipUtil.js` exporting `findSheetXml(zipContent, sheetId)` using the single-pattern version, and verify the module exports the function
- [ ] 1.2 Update `src/tools/xlsx/xlsxJson.js` to import `findSheetXml` from `./zipUtil.js` and remove its local copy, and verify the `xlsxToJson` suite still passes
- [ ] 1.3 Update `src/tools/xlsx/xlsxParser.js` to import `findSheetXml` from `./zipUtil.js`, remove its local copy, and drop the duplicate pattern entry, and verify the `xlsxToMarkdown` suite still passes

## 2. Unit tests

- [ ] 2.1 Add `tests/unit/tools/xlsx/zipUtil.test.js` covering: sheet present returns content, sheet absent returns null, and a zip map with extra worksheet variants, and verify the suite passes

## 3. Integration verification

- [ ] 3.1 Run `npm run lint` and the xlsx-related test suites, and verify all pass with no reference to a local `findSheetXml` definition remaining in `xlsxJson.js` or `xlsxParser.js`

## Workflow follow-up

- Archive the OpenSpec change and sync delta specs (handled by the create-feature pipeline after implementation).
