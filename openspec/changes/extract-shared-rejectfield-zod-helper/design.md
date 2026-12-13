# Design

## Context

See proposal.md - Why. The `rejectField` closure is currently defined locally inside the `.superRefine()` of six tool schemas. Each closure captures `data`, `ctx`, and `action` from the enclosing `superRefine` scope and returns a `(field, allowedActions) => void` function. The six copies are byte-identical.

## Goals / Non-Goals

**Goals:**
- Centralize the `rejectField` logic in `src/tools/common.js` as a single exported helper.
- Preserve byte-identical validation behavior (issue code, path, message format) so no schema test breaks.
- Keep the call-site invocation style unchanged: `rejectField("field", ["action1", "action2"])`.

**Non-Goals:**
- No change to validation semantics or error messages.
- No new dependencies.
- No changes to tool behavior or other tool schemas.

## Decisions

**Decision: Export a factory `rejectFieldForAction(data, ctx, action)` returning the closure.**

The closure needs access to `data`, `ctx`, and `action` from the enclosing `superRefine` scope. Rather than passing all three to every call site, the factory binds them once and returns a `(field, allowedActions) => void` closure. This preserves the exact call-site style while centralizing the logic.

- **Alternative considered:** Export a standalone `rejectField(data, ctx, action, field, allowedActions)` function and change every call site to pass all five arguments. Rejected: it would require rewriting ~60 call sites across six files and lose the concise `rejectField("field", [actions])` style.
- **Alternative considered:** Keep the closure in each file but import a shared message-format helper. Rejected: this only partially addresses the DRY violation; the closure logic itself would still be duplicated.

**Decision: Place the helper in `src/tools/common.js`.**

This is the established home for cross-tool zod/validation utilities (e.g., `validatePath`, `checkFileLimit`). It is already imported by `image` and is the natural shared module.

## Risks / Trade-offs

- [Message format drift] → The helper must reproduce the exact template literal `` `'${field}' is only valid for the '${allowedActions.join("' or '")}' action` ``. Verified against all six existing copies; unit tests assert the message.
- [Behavior change] → The helper preserves the `data[field] !== undefined && !allowedActions.includes(action)` guard exactly. Unit tests cover allowed/disallowed/absent/undefined/empty-array cases.
- [Missed call site] → After refactor, `grep -rn "const rejectField" src/` must return no matches; all six files import from `../common.js`.

## Migration Plan

No deployment or rollback concerns — this is a source-level refactor. The change ships via the normal PR flow targeting `main`.

## Open Questions

None.
