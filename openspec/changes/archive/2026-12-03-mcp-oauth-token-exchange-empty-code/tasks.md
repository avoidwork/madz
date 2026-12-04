# Tasks

## 1. Provider instance code storage

- [x] 1.1 In `src/tools/mcp/authProvider.js`, add `this._authorizationCode = undefined` to the constructor and verify the field is initialized
- [x] 1.2 In the callback handler inside `_startCallbackServer`, set `this._authorizationCode = code` when a valid redirect is captured, and verify the instance code is set alongside the `responseStore` write

## 2. prepareTokenRequest fix

- [x] 2.1 In `prepareTokenRequest`, read the code from `this._authorizationCode` first, then fall back to `responseStore.get(this._responseKey)?.code`, and verify the captured code is used
- [x] 2.2 In `prepareTokenRequest`, return `undefined` when no code is available so the SDK falls back to the passed `authorizationCode`, and verify the fallback behavior

## 3. Stop cleanup

- [x] 3.1 In `_stopCallbackServer`, clear `this._authorizationCode` along with the store entry and `_responseKey`, and verify the instance code is cleared on stop

## 4. Regression tests

- [x] 4.1 Add a regression test in `tests/unit/mcp/authProvider.test.js` verifying the captured code is transmitted in the token request body, and verify the test passes
- [x] 4.2 Add a regression test verifying that when the store entry is cleared / no code is available, the SDK falls back to the passed `authorizationCode`, and verify the test passes

## 5. Verification

- [x] 5.1 Run `npm run test` and verify all tests pass
- [x] 5.2 Run `npm run coverage` and verify coverage is maintained with no regressions
