# Tasks

## 1. Reset per-flow state in `_stopCallbackServer`

- [x] 1.1 In `src/mcp/authProvider.js`, add `this._codeVerifier = undefined;`, `this._state = undefined;`, and `this._authorizationUrl = undefined;` to `_stopCallbackServer` alongside the existing resets, and verify the method clears all per-flow state.

## 2. Add unit test

- [x] 2.1 Add a unit test in `tests/unit/mcp/authProvider.test.js` in the "callback server lifecycle" describe block that starts a flow, saves a code verifier, calls `_stopCallbackServer`, and asserts `isAuthorizationPending()` returns `false` and `codeVerifier()` returns `""`, and verify the test passes.

## 3. Verify

- [ ] 3.1 Run `npm run test` and confirm no regressions.
