# Proposal

## Why

The `rejectField` zod helper closure is copy-pasted byte-identically into six tool schemas (`image`, `audio`, `poppy`, `pptx`, `skills`, `session`), violating the project's DRY rule (AGENTS.md 1.4: no copy-paste blocks greater than three lines). Six identical copies means six places to fix when the error message or behavior changes.

## What Changes

- Add an exported factory `rejectFieldForAction(data, ctx, action)` to `src/tools/common.js` that returns the `(field, allowedActions) => void` closure.
- Update all six tool schema files to import the helper from `../common.js` and remove the local closure definition.
- Add unit tests for the shared helper in `tests/unit/tools/common.test.js`.
- No change to validation semantics, error messages, issue codes, or paths. No new dependencies.

## Capabilities

### New Capabilities

None — this is a pure refactor with no spec-level behavior change. `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None — no requirement changes.

## Non-goals

- No change to tool behavior, validation semantics, or error messages.
- No new dependencies or packages.
- No changes to other tool schemas beyond the six listed.

## Impact

- `src/tools/common.js` — add exported `rejectFieldForAction` helper.
- `src/tools/{image,audio,poppy,pptx,skills,session}/index.js` — import and use the shared helper; remove local closure.
- `tests/unit/tools/common.test.js` — add unit tests for the shared helper.
- Existing per-tool schema tests must continue to pass unchanged.
