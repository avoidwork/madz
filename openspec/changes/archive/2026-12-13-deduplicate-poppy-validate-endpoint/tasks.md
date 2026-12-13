# Tasks

## 1. Shared helper

- [x] 1.1 Add exported `validateEndpoint(endpoint)` to `src/tools/poppy/common.js` (empty → "endpoint is required", else delegate to `validateUrl`), and verify the new poppy common tests pass

## 2. Refactor modules

- [x] 2.1 Update `src/tools/poppy/browser.js` to import `validateEndpoint` from common.js and remove the local copy, and verify browser tests pass
- [x] 2.2 Update `src/tools/poppy/conversation.js` to import `validateEndpoint` from common.js and remove the local copy, and verify conversation tests pass
- [x] 2.3 Update `src/tools/poppy/tasks.js` to import `validateEndpoint` from common.js and remove the local copy, and verify tasks tests pass

## 3. Verification

- [x] 3.1 Run the relevant test suite (poppy browser/conversation/tasks/common) and lint, and verify all pass
