# Tasks

## 1. Preserve flow state in `_stopCallbackServer`

- [ ] 1.1 In `src/mcp/authProvider.js`, remove the resets of `_codeVerifier`, `_state`, `_authorizationUrl`, and `activeResponseKey` from `_stopCallbackServer()`, keeping only the listener close and `responseStore.delete(this._responseKey)`. Verify the unit test "clears per-flow state when the server stops" is updated to assert state is preserved and passes.

## 2. Complete the exchange from `readResponseStore()` in `mcpAuthImpl`

- [ ] 2.1 In `src/tools/mcp/index.js`, before returning the pending URL in `mcpAuthImpl`, check `readResponseStore()` for a captured code. If present, run the exchange via `authFn(provider, { authorizationCode })` (mirroring the `code` branch) and stop the callback server after the exchange completes. Verify the exchange completes rather than short-circuiting at `isAuthorizationPending()`.
- [ ] 2.2 Remove the "paste the callback URL back" instruction from the pending-flow branch, presenting the `authorizationUrl` and letting the browser redirect to the callback server. Verify the message no longer instructs the user to paste.

## 3. Add regression tests

- [ ] 3.1 Add a test that the callback server captures the code automatically and `readResponseStore()` returns it. Verify the test passes.
- [ ] 3.2 Add a test that flow state (`_codeVerifier`, `_state`) survives `_stopCallbackServer` on cancellation/timeout. Verify the test passes.
- [ ] 3.3 Add a test that a re-invoked `mcpAuthImpl` completes the exchange from `readResponseStore()` rather than returning the URL again. Verify the test passes.

## 4. Verify

- [ ] 4.1 Run `npm run test` and `npm run lint` and verify no regressions.
