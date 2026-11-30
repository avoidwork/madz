# Proposal

## Why

The mcp tool's OAuth browser auth flow is broken by the paste-as-message path. The intended mechanism is the callback server (`_startCallbackServer` in `src/mcp/authProvider.js`), which captures the authorization code automatically via a redirect back to the callback URI. Instead, the flow instructs the user to paste the callback URL back as a chat message, which collides with the harness (cancels the in-flight tool call) and tears down the provider's PKCE/client state so the token exchange cannot complete.

## What Changes

- **Preserve flow state in `_stopCallbackServer`**: Stop clearing `_codeVerifier`, `_state`, `_authorizationUrl`, and `activeResponseKey` on cancellation/timeout. Keep only the listener close and `responseStore.delete(this._responseKey)`, preserving `_codeVerifier`, `_state`, and `_clientInformation` so a re-invoked auth can complete the exchange.
- **Stop instructing the user to paste**: In `mcpAuthImpl` (`src/tools/mcp/index.js`), change the pending-flow branch to present the `authorizationUrl` and let the browser redirect to the callback server, removing the "paste the callback URL back" instruction.
- **Complete the exchange after code capture**: Before returning the pending URL, check `readResponseStore()` for a captured code. If present, run the exchange via `authFn(provider, { authorizationCode })` instead of short-circuiting at `isAuthorizationPending()`.
- **Ensure exchange completes before teardown**: Verify the exchange path runs to completion before `_stopCallbackServer()` is invoked, so preserved state is not torn down mid-exchange.
- **Add regression tests** covering automatic code capture, flow-state survival across cancellation/timeout, and re-invoked exchange completion.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-oauth-browser-flow`: The "Callback server stopped after flow completes or is cancelled" requirement currently mandates clearing all per-flow state (PKCE code verifier, state value, authorization URL) when the server stops. This is the root cause of the broken flow — it destroys the state needed to complete the exchange after cancellation/timeout. The requirement SHALL be updated so stopping the callback server preserves the PKCE code verifier, state value, and client information needed to complete a re-invoked exchange, while still clearing the response store entry.

## Impact

- `src/mcp/authProvider.js` — `_stopCallbackServer()` no longer resets per-flow PKCE/client state.
- `src/tools/mcp/index.js` — `mcpAuthImpl` checks `readResponseStore()` for a captured code and completes the exchange instead of returning a stale pending URL; removes the paste instruction.
- `tests/unit/mcp/authProvider.test.js` — the "clears per-flow state when the server stops" test is updated to assert state is preserved.
- New regression tests for the exchange-completion path.

## Non-goals

- Changing the callback server bind host or port configuration (the `callbackHost: 0.0.0.0` container scenario is out of scope for this fix).
- Altering the device (non-interactive) OAuth flow.
- Changing the token store format or persistence.
