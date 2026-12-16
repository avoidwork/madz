# Design

## Context

See proposal.md - Why. This is a documentation-only change: add JSDoc blocks to 9 exported symbols in `src/tools/` that lack an immediately-preceding doc comment. No runtime behavior changes.

## Goals / Non-Goals

**Goals:**
- Add an immediately-preceding JSDoc block to each of the 9 affected exported symbols.
- Follow the existing JSDoc style used elsewhere in `src/tools/` (with `@param` and `@returns` where applicable, per project conventions).
- Keep tests and lint passing.

**Non-Goals:**
- No changes to tool behavior, signatures, or logic.
- No new documentation tooling or generation pipeline.

## Decisions

- **Reposition `parseFormula` JSDoc.** The existing JSDoc block in `src/tools/spreadsheet/formulaParser.js` sits above the import, not immediately preceding the function. Move it directly above the function. Alternative considered: leave it in place — rejected, since the audit flags it as missing an immediately-preceding doc comment.
- **Add JSDoc to constants.** `DEFAULT_RATE_LIMIT` and `searchSchema` are exported constants; add a short JSDoc block describing their purpose.
- **Document bound re-exports and tool factories.** `findFreeSlots` (bound re-export) and the `config`/`code`/`image` tool factories get JSDoc describing their purpose and parameters.

## Risks / Trade-offs

- [Risk: JSDoc placement for `parseFormula`] → Mitigation: verify the block is directly above the function after the edit.
- [Risk: accidental logic change] → Mitigation: only add comment blocks; no code edits; tests and lint must pass.

## Migration Plan

None — documentation-only, no deploy or rollback concerns.
