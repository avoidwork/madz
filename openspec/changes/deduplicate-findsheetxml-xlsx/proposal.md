# Proposal

## Why

The `findSheetXml()` helper is duplicated between `src/tools/xlsx/xlsxJson.js` and `src/tools/xlsx/xlsxParser.js`. The parser's copy contains a literal bug: its `patterns` array lists the same path twice (`xl/worksheets/sheet${sheetId}.xml` appears twice), a leftover from an abandoned second pattern. This is dead duplication and a latent correctness hazard.

## What Changes

- Extract a single shared `findSheetXml(zipContent, sheetId)` helper into a new shared utility module `src/tools/xlsx/zipUtil.js`.
- The shared helper uses the single-pattern version: it builds `xl/worksheets/sheet${sheetId}.xml`, returns the content when the key exists in the zip map, and returns `null` otherwise.
- Update `src/tools/xlsx/xlsxJson.js` to import `findSheetXml` from `./zipUtil.js` and remove its local definition.
- Update `src/tools/xlsx/xlsxParser.js` to import `findSheetXml` from `./zipUtil.js` and remove its local definition, which also removes the duplicate pattern entry.
- Add unit tests for the shared helper covering: sheet present returns content; sheet absent returns null; nonexistent sheetId; and a zip map containing extra worksheet variants.
- Leave `getCellValue()` untouched in both files — the two versions have intentionally different semantics.

## Capabilities

This is a pure refactor: the duplicate pattern was a no-op (both entries identical), so no spec-level behavior changes. `skip_specs: true` is set in `.openspec.yaml`.

### New Capabilities

None.

### Modified Capabilities

None.

## Impact

- `src/tools/xlsx/xlsxJson.js` — remove local `findSheetXml`, import shared helper.
- `src/tools/xlsx/xlsxParser.js` — remove local `findSheetXml` (and the duplicate pattern), import shared helper.
- `src/tools/xlsx/zipUtil.js` — new shared utility module.
- `tests/unit/tools/zipUtil.test.js` — new unit tests for the shared helper.
- No public API change; `xlsxToJson` and `xlsxToMarkdown` signatures and behavior are unchanged.

## Non-goals

- Consolidating `getCellValue()` — the two versions differ semantically and are intentionally left alone.
- Changing the tool's public API, `index.js`, or `common.js`.
