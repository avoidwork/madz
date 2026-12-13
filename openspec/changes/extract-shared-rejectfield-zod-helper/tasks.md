# Tasks

## 1. Shared Helper

- [ ] 1.1 Add `import { z } from "zod";` to `src/tools/common.js` and export `rejectFieldForAction(data, ctx, action)` returning a `(field, allowedActions) => void` closure that reproduces the exact original behavior (same issue code, path, and message format). Verify the helper is importable and the module loads without error.

## 2. Update Call Sites

- [ ] 2.1 Update `src/tools/audio/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure with `const rejectField = rejectFieldForAction(data, ctx, action);`. Verify the audio schema tests pass.
- [ ] 2.2 Update `src/tools/image/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify the image schema tests pass.
- [ ] 2.3 Update `src/tools/poppy/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify the poppy schema tests pass.
- [ ] 2.4 Update `src/tools/pptx/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify the pptx schema tests pass.
- [ ] 2.5 Update `src/tools/session/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify the session schema tests pass.
- [ ] 2.6 Update `src/tools/skills/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify the skills schema tests pass.

## 3. Unit Tests

- [ ] 3.1 Add unit tests for `rejectFieldForAction` to `tests/unit/tools/common.test.js` covering: field present with allowed action (no issue), field present with disallowed action (issue added with correct path/message), field absent (no issue), empty `allowedActions` array, and field explicitly set to `undefined`. Verify the new tests pass.

## 4. Integration Verification

- [ ] 4.1 Run the full test suite and verify all existing per-tool schema tests (audio, image, poppy, pptx, session, skills) continue to pass unchanged.
- [ ] 4.2 Run lint and verify no lint errors are introduced.
