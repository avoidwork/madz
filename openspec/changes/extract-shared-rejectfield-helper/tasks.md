# Tasks

## 1. Shared Helper

- [ ] 1.1 Add `rejectFieldForAction(data, ctx, action)` export to `src/tools/common.js` (with `import { z } from "zod"` and JSDoc), copying the closure body verbatim from an existing tool schema; verify the export is importable via `node -e "import('./src/tools/common.js').then(m => console.log(typeof m.rejectFieldForAction))"` printing `function`.
- [ ] 1.2 Add unit tests for `rejectFieldForAction` in `tests/unit/tools/common.test.js` covering: allowed action (no issue), disallowed action (correct code/path/message), absent field (no issue), explicitly-`undefined` field (no issue), empty `allowedActions` array (present field rejected); verify `npm run test` passes with the new tests.

## 2. Call-Site Migration

- [ ] 2.1 Replace the local `rejectField` closure with `rejectFieldForAction(data, ctx, action)` in `src/tools/audio/index.js` and `src/tools/image/index.js`, importing the helper from `../common.js`; verify the audio and image schema tests pass unchanged.
- [ ] 2.2 Replace the local `rejectField` closure with `rejectFieldForAction(data, ctx, action)` in `src/tools/poppy/index.js` and `src/tools/pptx/index.js`, importing the helper from `../common.js`; verify the poppy and pptx schema tests pass unchanged.
- [ ] 2.3 Replace the local `rejectField` closure with `rejectFieldForAction(data, ctx, action)` in `src/tools/session/index.js` and `src/tools/skills/index.js`, importing the helper from `../common.js`; verify the session and skills schema tests pass unchanged.
- [ ] 2.4 Verify no local closures remain: `grep -rn "const rejectField" src/tools/` returns nothing.

## 3. Integration Verification

- [ ] 3.1 Run `npm run test`, `npm run lint`, and `npm run coverage`; verify all pass with no regressions.

## Workflow follow-up

- Archive this change and push the archive via commit-push.