# Design

## Context

See proposal.md - Why. The `findSheetXml()` helper is duplicated between `src/tools/xlsx/xlsxJson.js` and `src/tools/xlsx/xlsxParser.js`, and the parser's copy has a duplicate pattern entry. Both copies are internal (non-exported) and identical in intent; only the parser's copy carries the duplicate-pattern bug.

## Goals / Non-Goals

**Goals:**
- Consolidate `findSheetXml` into a single shared, exported helper.
- Eliminate the duplicate pattern entry in the parser.
- Preserve exact existing behavior of both `xlsxToJson` and `xlsxToMarkdown`.

**Non-Goals:**
- Consolidating `getCellValue()` — the two versions differ semantically (JSON converter preserves types; markdown parser returns strings and handles `inlineStr`).
- Changing the tool's public API, `index.js`, or `common.js`.

## Decisions

**Decision: Create a new shared module `src/tools/xlsx/zipUtil.js` exporting `findSheetXml(zipContent, sheetId)`.**

- Rationale: A single shared helper is the DRY-correct fix. The two copies were identical in intent; only the parser's copy had the duplicate-pattern bug. Consolidating removes the bug and future duplication risk.
- The helper uses the single-pattern version: builds `xl/worksheets/sheet${sheetId}.xml`, returns `zipContent.get(pattern)` when the key exists, else `null`.
- Alternatives considered:
  - Keep both copies and just fix the parser's duplicate entry: rejected — leaves duplication in place, violating DRY.
  - Put the helper in `common.js`: rejected — `common.js` is for cross-tool path/URL validation helpers; the helper is xlsx-specific and belongs in the xlsx module directory.

**Decision: Leave `getCellValue()` untouched in both files.**

- Rationale: The two versions have intentionally different semantics. Consolidating them would change behavior and is out of scope.

## Risks / Trade-offs

- [Behavioral regression] → The shared helper preserves the exact single-pattern lookup already used by `xlsxJson.js`; the parser's duplicate entry was a no-op (both entries identical), so behavior is unchanged. Existing xlsx tests verify both output paths.
- [Coverage gap on new module] → Add dedicated unit tests for the shared helper in `tests/unit/tools/zipUtil.test.js`.
