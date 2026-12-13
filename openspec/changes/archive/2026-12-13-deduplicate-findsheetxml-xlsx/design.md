# Design

## Context

See proposal.md - Why. `findSheetXml()` is duplicated in `xlsxJson.js` and `xlsxParser.js`; the parser copy has a duplicate path entry in its `patterns` array. Both copies are private (non-exported) functions within their modules.

## Goals / Non-Goals

**Goals:**

- Provide a single shared `findSheetXml(zipContent, sheetId)` implementation used by both xlsx modules.
- Fix the duplicate-pattern bug in the parser copy.
- Preserve existing behavior of `xlsxToJson` and `xlsxToMarkdown` exactly.

**Non-Goals:**

- Unifying `getCellValue()` (deliberate semantic difference).
- Any change to the xlsx tool's public interface or registered tool surface.

## Decisions

**Decision: Create `src/tools/xlsx/zipUtil.js` as the shared home.**
The xlsx directory has no shared module today. A dedicated `zipUtil.js` holds zip-content helpers, matching the pattern of other tool directories that extract shared helpers (e.g. `src/tools/common.js`). Alternative considered: placing it in `src/tools/common.js` — rejected, since that module is cross-tool and this helper is xlsx-specific.

**Decision: Use the single-pattern version as canonical.**
The single-pattern form (`[xl/worksheets/sheet${sheetId}.xml]`) is the correct behavior. The parser's duplicate entry is a bug, not a fallback — both entries are identical, so the loop never does anything the single entry doesn't. The canonical helper uses the single pattern.

**Decision: Export `findSheetXml` from `zipUtil.js` and import it in both callers.**
Both callers currently define it as a private function. Moving it to a shared module and importing it removes the duplication and the drift risk. The function signature is unchanged.

## Risks / Trade-offs

- [Behavior change in parser] → The parser previously iterated a two-entry array with identical entries; the single-pattern version behaves identically (same lookup, same result). No observable change.
- [Import path drift] → Both callers import from `./zipUtil.js`; verified by the existing xlsxJson/xlsxParser test suites passing unchanged.

## Migration Plan

Pure refactor within the xlsx tool directory. No deployment or rollback concerns beyond reverting the change.
