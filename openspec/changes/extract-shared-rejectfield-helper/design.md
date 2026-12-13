# Design

## Context

See proposal.md — Why. Six tool schemas (`src/tools/{audio,image,poppy,pptx,session,skills}/index.js`) each define an identical local `rejectField` closure inside their `.superRefine()` callback. `src/tools/common.js` is the established home for cross-tool utilities (`validatePath`, `checkFileLimit`, `validateFormat`, etc.) and currently does not import `zod`.

## Goals / Non-Goals

**Goals:**
- One exported helper, six call sites, byte-identical validation behavior.
- Minimal diff at call sites: existing `rejectField("field", [...])` invocations stay untouched.

**Non-Goals:**
- Restructuring the tool schemas beyond the closure swap.
- Changing any message format, issue code, or path.

## Decisions

1. **Factory-closure shape: `rejectFieldForAction(data, ctx, action)` returns `(field, allowedActions) => void`.**
   The factory closes over the `.superRefine()` callback's `data`, `ctx`, and `action`, so each call site becomes a one-line `const rejectField = rejectFieldForAction(data, ctx, action);` and every existing `rejectField(...)` invocation is unchanged.
   *Alternative considered:* a flat function `rejectField(data, ctx, action, field, allowedActions)` — rejected because it would rewrite every one of the ~60 call sites, enlarging the diff and the risk surface for zero benefit.

2. **Home: `src/tools/common.js`, adding `import { z } from "zod"`.**
   It is the existing cross-tool utility module; `zod` is already a project dependency and no import cycle is introduced (common.js imports only sandbox/pathResolver and node builtins today).
   *Alternative considered:* a new `src/tools/validation.js` — rejected as unnecessary file proliferation for a single helper.

3. **Preserve the `data[field] !== undefined` check exactly.**
   An explicitly-`undefined` field is treated as absent, matching current semantics in all six copies.

## Risks / Trade-offs

- [Message format drift during extraction] → The helper body is copied verbatim from the existing closure; unit tests assert the exact message string including the `' or '` join.
- [A call site keeps a stale local closure] → `grep -rn "const rejectField" src/tools/` must return nothing after the change; verified in the audit step.
- [Behavior change slipping into a "pure refactor"] → Existing per-tool schema tests for all six tools are the integration guard and must pass unchanged.