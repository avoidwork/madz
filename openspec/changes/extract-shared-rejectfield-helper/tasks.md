# Tasks

## 1. Shared Helper

- [ ] 1.1 Add `rejectFieldForAction(data, ctx, action)` export to `src/tools/common.js` and verify it is importable from the module
- [ ] 1.2 Add unit tests for `rejectFieldForAction` in `tests/unit/tools/common.test.js` covering allowed action (no issue), disallowed action (issue with correct path/message), absent field (no issue), empty `allowedActions`, and `undefined` field, and verify `npm run test` passes for the common suite

## 2. Update Call Sites

- [ ] 2.1 Update `src/tools/audio/index.js` to import and use the shared helper, and verify the audio schema tests pass
- [ ] 2.2 Update `src/tools/image/index.js` to import and use the shared helper, and verify the image schema tests pass
- [ ] 2.3 Update `src/tools/poppy/index.js` to import and use the shared helper, and verify the poppy schema tests pass
- [ ] 2.4 Update `src/tools/pptx/index.js` to import and use the shared helper, and verify the pptx schema tests pass
- [ ] 2.5 Update `src/tools/skills/index.js` to import and use the shared helper, and verify the skills schema tests pass
- [ ] 2.6 Update `src/tools/session/index.js` to import and use the shared helper, and verify the session schema tests pass

## 3. Verification

- [ ] 3.1 Run `npm run test` and verify the full suite passes
- [ ] 3.2 Run `npm run lint` and verify lint passes

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
