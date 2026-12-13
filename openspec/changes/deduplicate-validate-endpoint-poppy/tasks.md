# Tasks

## 1. Shared Helper

- [ ] 1.1 Add an exported `async function validateEndpoint(endpoint)` to `src/tools/poppy/common.js` that returns `{ ok: false, error: "endpoint is required" }` for a falsy endpoint and otherwise delegates to `validateUrl(endpoint)`, importing `validateUrl` from `./discovery.js`. Verify the function is exported and delegates correctly.
- [ ] 1.2 Remove the local `validateEndpoint` definition from `src/tools/poppy/browser.js` and import `validateEndpoint` from `./common.js`. Verify the module imports the shared helper and no local definition remains.
- [ ] 1.3 Remove the local `validateEndpoint` definition from `src/tools/poppy/conversation.js` and import `validateEndpoint` from `./common.js`. Verify the module imports the shared helper and no local definition remains.
- [ ] 1.4 Remove the local `validateEndpoint` definition from `src/tools/poppy/tasks.js` and import `validateEndpoint` from `./common.js`. Verify the module imports the shared helper and no local definition remains.
- [ ] 1.5 Remove any now-unused `validateUrl` imports from browser.js, conversation.js, and tasks.js so no dead imports remain. Verify `grep -rn "validateUrl" src/tools/poppy/{browser,conversation,tasks}.js` returns nothing.

## 2. Tests

- [ ] 2.1 Create `tests/unit/tools/poppy/common.test.js` following the project's `node:test` + `node:assert/strict` conventions, covering: empty endpoint returns `{ ok: false, error: "endpoint is required" }`; valid HTTPS endpoint delegates to `validateUrl` and returns `{ ok: true }`; private/loopback URLs rejected; whitespace-only and non-string input edge cases. Verify the new test file passes.

## 3. Verification

- [ ] 3.1 Run the poppy unit tests (`npm run test` or targeted `node --test tests/unit/tools/poppy/`) and verify all pass, including existing browser/conversation/tasks tests unchanged.
- [ ] 3.2 Run lint (`npm run lint`) and verify it passes with no new issues.
