# Proposal

## Why

The MCP OAuth callback server's `_stopCallbackServer` resets `_callbackServer` and `_responseKey` but not `_codeVerifier`, leaking latent per-flow state. This is harmless today because `isAuthorizationPending()` gates on `_callbackServer`, but it becomes a real leak once a completion path (Issue #2194) is added. Stopping the callback server should fully reset all per-flow state so no stale state leaks into a subsequent flow.

## What Changes

- `_stopCallbackServer` in `src/mcp/authProvider.js` now resets `_codeVerifier`, `_state`, and `_authorizationUrl` in addition to the existing `_callbackServer` / `_responseKey` / `_callbackTimer` resets.
- Add a unit test in `tests/unit/mcp/authProvider.test.js` asserting that after `_stopCallbackServer`, `isAuthorizationPending()` returns `false` and `codeVerifier()` returns `""`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-oauth-browser-flow`: The "Callback server stopped after flow completes or is cancelled" requirement is updated to require that stopping the callback server also clears the PKCE code verifier and other per-flow state, not just the server and response store entry.

## Impact

- `src/mcp/authProvider.js` — `_stopCallbackServer` clears `_codeVerifier`, `_state`, and `_authorizationUrl`.
- `tests/unit/mcp/authProvider.test.js` — new test in the "callback server lifecycle" describe block.
- No API or dependency changes.

## Non-goals

- No change to the completion path (Issue #2194) or token exchange logic.
- No change to non-browser flow behavior.
