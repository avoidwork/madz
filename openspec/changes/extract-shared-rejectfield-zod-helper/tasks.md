# Tasks

## 1. Add Shared Helper

- [ ] 1.1 Add exported `rejectFieldForAction(data, ctx, action)` factory to `src/tools/common.js` returning the `(field, allowedActions) => void` closure with byte-identical behavior (same `z.ZodIssueCode.custom`, `path: [field]`, and message format). Verify `grep -n "rejectFieldForAction" src/tools/common.js` shows the export.
- [ ] 1.2 Add unit tests for `rejectFieldForAction` in `tests/unit/tools/common.test.js` covering: field present with allowed action (no issue), field present with disallowed action (issue added with correct path/message), field absent (no issue), empty `allowedActions` array, and field explicitly `undefined` vs missing. Verify `npm run test -- tests/unit/tools/common.test.js` passes.

## 2. Update Tool Schemas

- [ ] 2.1 Update `src/tools/image/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify `grep -c "const rejectField" src/tools/image/index.js` returns 0.
- [ ] 2.2 Update `src/tools/audio/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify `grep -c "const rejectField" src/tools/audio/index.js` returns 0.
- [ ] 2.3 Update `src/tools/poppy/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify `grep -c "const rejectField" src/tools/poppy/index.js` returns 0.
- [ ] 2.4 Update `src/tools/pptx/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify `grep -c "const rejectField" src/tools/pptx/index.js` returns 0.
- [ ] 2.5 Update `src/tools/skills/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify `grep -c "const rejectField" src/tools/skills/index.js` returns 0.
- [ ] 2.6 Update `src/tools/session/index.js` to import `rejectFieldForAction` from `../common.js` and replace the local closure. Verify `grep -c "const rejectField" src/tools/session/index.js` returns 0.

## 3. Verification

- [ ] 3.1 Run `npm run test` and verify all tests pass.
- [ ] 3.2 Run `npm run lint` and verify no lint errors.
- [ ] 3.3 Run `npm run coverage` and verify coverage is maintained.
- [ ] 3.4 Verify `grep -rn "const rejectField" src/` returns no matches (all local closures removed).
