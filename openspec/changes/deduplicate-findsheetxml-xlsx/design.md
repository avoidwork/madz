# Design

## Context

See proposal.md — Why. The xlsx tool has two modules (`xlsxJson.js`, `xlsxParser.js`) that each define a private `findSheetXml(zipContent, sheetId)` helper. The parser's copy has a duplicate pattern entry. Both operate on a `Map<string, string>` of internal zip path → content. This is a pure refactor with no behavior change.

## Goals / Non-Goals

**Goals:**
- Consolidate `findSheetXml` into a single shared module under `src/tools/xlsx/`.
- Remove the duplicate pattern entry in the parser's copy.
- Preserve exact existing behavior (return content if path present, else null).

**Non-Goals:**
- Unifying `getCellValue()` across the two modules (deliberate semantic difference).
- Any change to the `xlsx-extraction` spec requirements.

## Decisions

**Decision 1: Create a new shared module `src/tools/xlsx/zipUtil.js` exporting `findSheetXml`.**
- Rationale: A dedicated utility module keeps the shared helper discoverable and testable in isolation, rather than exporting it from one of the two consumers (which would create an awkward dependency between them).
- Alternatives considered:
  - Export from `xlsxJson.js` and import into `xlsxParser.js` — rejected: creates a coupling between the two converters and an unclear ownership.
  - Inline the single-pattern logic in both — rejected: does not solve the duplication.

**Decision 2: Use the single-pattern version.**
- Rationale: The parser's second entry is a literal duplicate of the first (`xl/worksheets/sheet${sheetId}.xml` twice). The single-pattern version in `xlsxJson.js` is the correct, non-redundant form. There is no evidence of a second distinct pattern ever being intended.
- Alternatives considered: Keeping a multi-pattern array — rejected: the only "second pattern" is a duplicate, so a single-element array is equivalent and removes dead weight.

**Decision 3: `skip_specs: true`.**
- Rationale: This is a pure refactor. The `xlsx-extraction` capability requirements (XLSX → markdown/JSON conversion) are unchanged. No spec-level behavior changes, so no spec delta is warranted.

## Risks / Trade-offs

- [Behavioral regression in sheet lookup] → Mitigation: the shared function is a verbatim copy of the existing single-pattern logic; existing xlsxJson and xlsxParser tests must pass unchanged, plus new unit tests for the shared helper.
- [Circular import] → Mitigation: `zipUtil.js` has no imports from the consumers; it is a leaf module.
