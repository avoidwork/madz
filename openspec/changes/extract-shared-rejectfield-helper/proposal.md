# Proposal

## Why

The `rejectField` zod closure — a 9-line function that rejects action-inapplicable fields inside `.superRefine()` — is copy-pasted byte-identically into six tool schemas (audio, image, poppy, pptx, session, skills), violating the project's DRY rule (AGENTS.md 1.4: no copy-paste blocks greater than three lines). Six copies means six places to fix when the error message or behavior changes, and the copies have already begun to drift in comments.

## What Changes

- Add an exported `rejectFieldForAction(data, ctx, action)` factory to `src/tools/common.js` that returns the `(field, allowedActions) => void` closure, producing byte-identical zod issues (same code, path, and message format).
- Replace the local `rejectField` closure in the six tool schemas (`src/tools/{audio,image,poppy,pptx,session,skills}/index.js`) with the shared helper.
- Add unit tests for the new helper in `tests/unit/tools/common.test.js`.
- No behavior change: validation semantics, issue codes, paths, and messages remain identical.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a pure refactor with byte-identical behavior — no spec-level behavior changes. `skip_specs: true` is set in `.openspec.yaml`.

## Impact

- **Code**: `src/tools/common.js` (new export, adds `zod` import); six tool schema files (closure swapped for import); `tests/unit/tools/common.test.js` (new tests).
- **APIs**: None — tool input schemas behave identically.
- **Dependencies**: None — `zod` is already a project dependency.
- **Systems**: None.

## Non-goals

- Changing validation behavior, error messages, or issue codes.
- Refactoring any other duplicated logic in the tool schemas.
- Adding new packages or dependencies.