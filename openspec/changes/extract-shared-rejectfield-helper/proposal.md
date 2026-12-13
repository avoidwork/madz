# Proposal

## Why

The `rejectField` zod helper — a 9-line closure that rejects action-inapplicable fields in `.superRefine()` — is copy-pasted byte-identically into six tool schemas, violating the project's DRY rule (AGENTS.md 1.4: no copy-paste blocks greater than three lines). Six identical copies means six places to fix when the error message or behavior changes.

## What Changes

- Add an exported `rejectFieldForAction(data, ctx, action)` helper to `src/tools/common.js` that returns a `(field, allowedActions) => void` closure.
- Update all six call sites (`audio`, `image`, `poppy`, `pptx`, `skills`, `session`) to import the helper and replace the inline closure.
- Add unit tests for the new helper in `tests/unit/tools/common.test.js`.
- Behavior remains byte-identical (same issue code, path, and message format). No schema becomes more or less permissive.

## Capabilities

This is a pure refactor with no spec-level behavior change. No capability requirements change, so `skip_specs: true` is set in `.openspec.yaml`.

## Impact

- **Code**: `src/tools/common.js` (new export); six tool files import the helper and remove the inline closure.
- **Tests**: `tests/unit/tools/common.test.js` gains unit tests for the new helper.
- **Dependencies**: None added. `zod` is already a dependency of the tool layer.

## Non-goals

- Changing the behavior of any existing schema or action.
- Refactoring any other duplicated logic in the tool layer.
- Adding new packages or abstractions beyond the single shared helper.
