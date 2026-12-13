# Proposal

## Why

`findSheetXml()` is duplicated between `src/tools/xlsx/xlsxJson.js` and `src/tools/xlsx/xlsxParser.js`, and the parser's copy contains a literal bug: its `patterns` array lists the same path twice. The duplication has already drifted once, and the dead duplicate entry is a signal the two copies are not being kept in sync. This is a pure refactor — no behavior changes.

## What Changes

- Extract a single `findSheetXml(zipContent, sheetId)` into a shared xlsx utility module `src/tools/xlsx/zipUtil.js`, using the single-pattern version.
- Update `xlsxJson.js` to import `findSheetXml` from the shared module and remove its local copy.
- Update `xlsxParser.js` to import `findSheetXml` from the shared module and remove its local copy (including the duplicate pattern entry).
- Add unit tests for the shared helper in `tests/unit/tools/zipUtil.test.js`.
- Leave `getCellValue()` alone — the two versions have intentionally different semantics (typed values vs string-only with inlineStr support); converging them is out of scope.

## Capabilities

### New Capabilities

None — this is a pure refactor with no spec-level behavior change. The existing `xlsx-extraction` capability requirements (XLSX to markdown/JSON conversion) are unchanged.

### Modified Capabilities

None.

## Impact

- `src/tools/xlsx/zipUtil.js` (new) — exports `findSheetXml`.
- `src/tools/xlsx/xlsxJson.js` — import shared helper, remove local copy.
- `src/tools/xlsx/xlsxParser.js` — import shared helper, remove local copy and duplicate pattern.
- `tests/unit/tools/zipUtil.test.js` (new) — unit tests for the shared helper.
- No new dependencies. No API surface change.

## Non-goals

- Unifying `getCellValue()` across the two modules — deferred; the semantic difference (type coercion vs inlineStr handling) is deliberate and converging it changes output behavior.
