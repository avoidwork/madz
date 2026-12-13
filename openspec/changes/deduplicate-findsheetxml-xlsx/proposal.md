# Proposal

## Why

`findSheetXml()` is duplicated between `src/tools/xlsx/xlsxJson.js` (line 54) and `src/tools/xlsx/xlsxParser.js` (line 59), and the parser's copy contains a literal bug: its `patterns` array lists the same path twice (`xl/worksheets/sheet${sheetId}.xml` twice), a leftover from an abandoned second pattern. Two copies of the same helper with silent drift is a maintenance hazard.

## What Changes

- Extract a single `findSheetXml(zipContent, sheetId)` into a shared xlsx utility module `src/tools/xlsx/zipUtil.js`, using the single-pattern version.
- Update both `xlsxJson.js` and `xlsxParser.js` to import it, removing their local copies.
- Remove the duplicate pattern entry from the parser's copy (the bug).
- Leave `getCellValue()` alone — the two versions have intentionally different semantics (typed values vs string-only with inlineStr support).

## Capabilities

### New Capabilities

None. This is a pure refactor with no spec-level behavior change.

### Modified Capabilities

None. No requirement changes.

## Impact

- **Code**: `src/tools/xlsx/zipUtil.js` (new), `src/tools/xlsx/xlsxJson.js`, `src/tools/xlsx/xlsxParser.js`.
- **Tests**: New `tests/unit/tools/xlsx/zipUtil.test.js`; existing `xlsxJson` and `xlsxParser` suites must pass unchanged.
- **Dependencies**: None added.

## Non-goals

- Unifying `getCellValue()` — the semantic difference (type coercion vs inlineStr handling) is deliberate and deserves its own change.
- Changing the behavior of `xlsxToJson` or `xlsxToMarkdown`.
