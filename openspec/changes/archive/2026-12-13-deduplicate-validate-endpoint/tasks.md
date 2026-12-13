# Tasks

## 1. Extract shared helper

- [x] 1.1 Add exported `validateEndpoint(endpoint)` to `src/tools/poppy/common.js` (import `validateUrl` from `./discovery.js`) and verify it returns `{ ok: false, error: "endpoint is required" }` for a falsy endpoint and delegates to `validateUrl` otherwise
- [x] 1.2 Remove the local `validateEndpoint` definition from `src/tools/poppy/browser.js`, import it from `./common.js`, and verify `npm run lint` passes on the file
- [x] 1.3 Remove the local `validateEndpoint` definition from `src/tools/poppy/conversation.js`, import it from `./common.js`, and verify `npm run lint` passes on the file
- [x] 1.4 Remove the local `validateEndpoint` definition from `src/tools/poppy/tasks.js`, import it from `./common.js` (retaining the `validateUrl` import used directly for `entry.url`), and verify `npm run lint` passes on the file

## 2. Tests

- [x] 2.1 Add `tests/unit/tools/poppy/common.test.js` covering: empty endpoint returns `{ ok: false, error: "endpoint is required" }`; valid HTTPS endpoint delegates to `validateUrl` and returns `{ ok: true }`; private/loopback URLs rejected; non-string input handled, and verify the new tests pass
- [x] 2.2 Verify existing browser/conversation/tasks poppy tests still pass unchanged

## Workflow follow-up

- Archive the change after implementation is complete.
