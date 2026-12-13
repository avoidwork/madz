# Design

## Context

See proposal.md - Why. The `rejectField` closure is byte-identical across six tool schemas. `src/tools/common.js` is the established home for cross-tool utilities (it already exports `validatePath`, `checkFileLimit`, ZIP helpers, etc.) but does not currently import `z` from `zod`.

## Goals / Non-Goals

**Goals:**
- Provide a single exported helper in `src/tools/common.js` that reproduces the exact `rejectField` behavior.
- Update all six call sites to use the shared helper with a minimal diff.
- Add unit tests proving the helper's behavior.

**Non-Goals:**
- No change to per-action required-field checks.
- No change to the differing comment lines above each closure beyond removing them as redundant.
- No change to any other duplicated code.

## Decisions

**Decision: Helper returns a closure rather than taking `(field, allowedActions)` directly.**

The six call sites invoke `rejectField("field", [...])` many times. Returning a closure `(field, allowedActions) => void` from `rejectFieldForAction(data, ctx, action)` lets each call site replace only the closure definition line:

```js
const rejectField = rejectFieldForAction(data, ctx, action);
```

while keeping every `rejectField(...)` invocation unchanged. This minimizes the diff and the risk of behavioral drift.

*Alternative considered:* A direct `rejectFieldForAction(data, ctx, action, field, allowedActions)` signature would require rewriting every call site, producing a much larger diff and more chance of error. Rejected.

**Decision: Place the helper in `src/tools/common.js`.**

It is the natural home for cross-tool zod utilities and is already imported by tool schemas (e.g., `image/index.js` imports `validatePath` from `../common.js`). All six tools are at `src/tools/<tool>/index.js`, so the import path is uniformly `../common.js`.

**Decision: Preserve byte-identical behavior.**

The helper must reproduce the exact issue code (`z.ZodIssueCode.custom`), path (`[field]`), and message format (`` `'${field}' is only valid for the '${allowedActions.join("' or '")}' action` ``), plus the `data[field] !== undefined` guard and the `allowedActions.includes(action)` check. This guarantees no schema becomes more permissive or restrictive.

## Risks / Trade-offs

- [Behavioral drift] → Mitigated by preserving the exact closure body and by the existing per-tool schema tests (image, poppy, pptx, audio, session, skills) which must continue to pass unchanged.
- [Import path error] → All six tools are at the same depth (`src/tools/<tool>/index.js`), so `../common.js` is uniform. Verified against existing imports.
- [Comment drift] → The differing comments above each closure are not part of the closure and are removed as redundant; this does not affect behavior.

## Migration Plan

No runtime migration. The refactor is source-only and ships in a single PR. Rollback is a revert of the PR.

## Open Questions

None.
