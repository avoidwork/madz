# Proposal

## Why

The `rejectField` zod helper closure — a 9-line closure that rejects action-inapplicable fields in `.superRefine()` — is copy-pasted byte-identically into six tool schemas (audio, image, poppy, pptx, session, skills). This violates the project's DRY rule (AGENTS.md §1.4: no copy-paste code blocks greater than three lines), and the copies have already begun to drift in their preceding comments. Six identical copies means six places to fix when the error message or behavior changes.

## What Changes

- Extract the `rejectField` closure into `src/tools/common.js` as an exported helper `rejectFieldForAction(data, ctx, action)` that returns a `(field, allowedActions) => void` closure.
- Update all six tool schemas (`src/tools/audio/index.js`, `src/tools/image/index.js`, `src/tools/poppy/index.js`, `src/tools/pptx/index.js`, `src/tools/session/index.js`, `src/tools/skills/index.js`) to import the shared helper and use it instead of their local closure.
- Add unit tests for the shared helper in `tests/unit/tools/common.test.js`.
- Behavior remains byte-identical: same issue code, path, and message format. No schema becomes more permissive or restrictive.

## Capabilities

### New Capabilities

None. This is a pure refactor with no spec-level behavior change, so `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Impact

- `src/tools/common.js` — add `import { z } from "zod";` and the exported `rejectFieldForAction` helper.
- Six tool schema files — replace local closure with shared helper import.
- `tests/unit/tools/common.test.js` — add unit tests for the new helper.
- No new dependencies. No API or behavior change.

## Non-goals

- No change to the per-action required-field checks or any other validation logic in the six schemas.
- No change to the differing comment lines above each closure beyond removing them as they become redundant.
- No change to any other duplicated code in the codebase.
