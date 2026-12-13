# Design

## Context

See proposal.md - Why. The `rejectField` closure is byte-identical across six tool schemas. `src/tools/common.js` is the established home for cross-tool zod utilities (it already exports `validatePath`, `checkFileLimit`, `validateZip`, and ZIP/XML helpers). The refactor is a pure extraction with no spec-level behavior change.

## Goals / Non-Goals

**Goals:**
- Provide a single shared `rejectFieldForAction` helper in `src/tools/common.js`.
- Update all six call sites to import it, preserving byte-identical rejection semantics.
- Add unit tests covering the helper's behavior.

**Non-Goals:**
- Changing any schema's behavior or permissiveness.
- Refactoring other duplicated logic in the tool layer.

## Decisions

### 1. Helper signature: `rejectFieldForAction(data, ctx, action)` returning a closure

The helper takes the zod `data`, the `ctx` (refinement context), and the `action`, and returns a `(field, allowedActions) => void` closure. This keeps the call sites' `rejectField("field", [...])` call shape unchanged, minimizing the diff and preserving the exact issue path/message semantics.

**Alternatives considered:**
- A direct `rejectField(data, ctx, action, field, allowedActions)` function: would require rewriting every call site's argument order, a larger diff with more risk.
- A closure factory taking only `(data, ctx)` and reading `action` from `data`: couples the helper to the `action` field's presence in `data`, which is true at all six call sites but less explicit. Passing `action` explicitly is clearer and matches the existing `const { action } = data;` destructuring.

### 2. Import `z` in `common.js`

The helper uses `z.ZodIssueCode.custom`. Importing `z` from `zod` in `common.js` is the simplest way to preserve the exact issue code without changing message semantics. `zod` is already a transitive dependency of the tool layer and `common.js` is tool-specific.

**Alternatives considered:**
- Passing the issue code as a parameter: adds ceremony and risks divergence from the canonical `z.ZodIssueCode.custom`.
- Hardcoding the string `"custom"`: `z.ZodIssueCode.custom` is the canonical reference; hardcoding a magic string is less robust.

### 3. Preserve `const { action } = data;` at each call site

Each schema uses `action` elsewhere in its `.superRefine()` body (e.g., `if (action === "transcribe" ...)`). The destructuring stays; only the inline closure is replaced with `const rejectField = rejectFieldForAction(data, ctx, action);`.

## Risks / Trade-offs

- [Adding a `zod` import to `common.js`] → `zod` is already a dependency of the tool layer; the import is additive and does not change the module's public contract.
- [Empty `allowedActions` array] → `allowedActions.join("' or '")` yields `""`, so the message becomes `'field' is only valid for the '' action`. This is preserved exactly as the current behavior.
- [Field `undefined` vs missing] → both are treated as absent (`data[field] !== undefined` is false), so no issue is added. Preserved exactly.

## Migration Plan

No deployment or rollback concerns — this is a source-level refactor. The change ships with the PR and is covered by the existing per-tool schema tests plus the new unit tests.

## Open Questions

None.
