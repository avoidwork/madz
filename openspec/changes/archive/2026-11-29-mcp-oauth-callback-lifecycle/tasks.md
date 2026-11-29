# Tasks

## 1. Callback server lifecycle

- [ ] 1.1 In `src/mcp/authProvider.js` `redirectToAuthorization`, wrap the `clarify()` call in a `try/finally` that invokes `await this._stopCallbackServer()`, and verify the server is stopped and the store entry cleared on both success and cancel paths via a unit test.
- [ ] 1.2 Wire `this._callbackTimeout` into `_startCallbackServer` with a real `setTimeout` that stops the server and clears the store entry on fire, and verify a timeout test passes.
- [ ] 1.3 Clear the timeout timer in `_stopCallbackServer` and call `timer.unref()`, and verify no dangling timer fires after the server is stopped.

## 2. Response store scoping and bind address

- [ ] 2.1 Change `readResponseStore()` to return the entry for the current flow's `_responseKey` rather than the globally-newest entry, and verify a stale-entry test passes.
- [ ] 2.2 Update the TUI silent poller in `src/tui/conversationArea.js` to read the current flow's response, and verify the poller does not resume a new flow with a stale entry.
- [ ] 2.3 Bind the callback server to loopback (`127.0.0.1`) by default with a configurable bind host, and align the redirect URL with the bound address; verify the bind/redirect alignment test passes.

## 3. Error handling and code_verifier

- [ ] 3.1 Add a persistent `server.on("error", ...)` handler for request-time errors while keeping the pre-listen `once("error", reject)`, and verify request-time errors are logged without crashing.
- [ ] 3.2 Only set `code_verifier` in `prepareTokenRequest` when `this._codeVerifier` is present, and verify the conditional code_verifier test passes.

## 4. Regression tests

- [ ] 4.1 Extend `tests/unit/mcp/authProvider.test.js` to cover server stopped after flow completion, timeout enforcement, per-flow response store scoping, bind/redirect alignment, and conditional code_verifier; verify `npm run test` passes.
- [ ] 4.2 Run `npm run coverage` and verify no regressions in coverage.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
