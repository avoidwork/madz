# Proposal

## Why

The MCP OAuth2 callback server in `src/mcp/authProvider.js` has lifecycle and correctness bugs: the callback server is never stopped in production, the documented callback timeout does not exist, the response store returns the globally-latest entry rather than the current flow's, and there is a bind address / redirect URI mismatch. These cause port leaks, indefinite hangs, and stale-code resumption of new clarify flows.

## What Changes

- Stop the callback server in production after the browser flow completes or is cancelled, clearing the response store entry on every exit path.
- Wire `_callbackTimeout` into the callback server so a real timer enforces the documented timeout, stopping the server and clearing the store when the user never completes the flow.
- Scope `readResponseStore()` to the current flow's `_responseKey` so stale entries from prior flows are never resumed by a new clarify flow.
- Bind the callback server to loopback by default and align the redirect URL with the bound address, avoiding exposure of the unauthenticated callback endpoint to the network.
- Add a persistent `server.on("error", ...)` handler for request-time errors.
- Only send `code_verifier` in `prepareTokenRequest` when PKCE is actually in use.
- Add regression tests for the production lifecycle.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-oauth-browser-flow`: The "Callback server enforces a timeout" requirement becomes real (a timer actually stops the server and clears the store), and the "Silent poller resumes the graph" requirement is scoped to the current flow's response rather than the globally-latest entry. The callback server lifecycle (stop on completion/cancel) and loopback binding are also specified.

## Impact

- `src/mcp/authProvider.js` — callback server lifecycle, timeout enforcement, response store scoping, bind address, runtime error handling, conditional `code_verifier`.
- `src/tui/conversationArea.js` — silent poller reads the current flow's response.
- `tests/unit/mcp/authProvider.test.js` — regression tests.

## Non-goals

- Not changing the non-interactive (device) OAuth flow.
- Not changing the token store persistence format.
- Not adding a new OAuth provider or flow type.
