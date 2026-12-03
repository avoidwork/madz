# Proposal

## Why

The MCP OAuth2 browser-flow token exchange fails with "code is required" because the authorization code captured by the localhost callback server is never transmitted to the token endpoint. The SDK's `fetchToken` prefers `provider.prepareTokenRequest()` over the `authorizationCode` argument passed to `auth`, and our `prepareTokenRequest` reads the code from a module-level `responseStore` keyed by `this._responseKey`. When `_responseKey` is unset, or the store entry is empty/cleared, it emits an empty `code` param and the token endpoint rejects.

## What Changes

- Store the captured authorization code on the provider instance (`this._authorizationCode`) when the callback server captures a valid redirect.
- Make `prepareTokenRequest(scope)` read the code from the instance first, then fall back to the `responseStore` entry keyed by `_responseKey`.
- Guard against an empty code: when no code is available, `prepareTokenRequest` returns `undefined` so the SDK falls back to `prepareAuthorizationCodeRequest(authorizationCode, ...)` and uses the passed `authorizationCode` rather than sending an empty `code`.
- Clear `this._authorizationCode` in `_stopCallbackServer` along with the store entry and `_responseKey`.
- Add a regression test covering the captured-code path and the cleared-store fallback path.

## Capabilities

### New Capabilities

- `mcp-oauth-token-exchange`: Ensures the authorization code captured by the MCP OAuth2 browser-flow callback server is reliably transmitted to the token endpoint, including the fallback to the `authorizationCode` passed to the SDK `auth` when no code is available in the response store.

### Modified Capabilities

- `mcp-oauth-browser-flow`: The "Authorization code exchange" requirement is updated to specify that the captured code is stored on the provider instance and that `prepareTokenRequest` must return `undefined` when no code is available so the SDK falls back to the passed `authorizationCode`.

## Impact

- `src/tools/mcp/authProvider.js` — `prepareTokenRequest`, `_startCallbackServer` callback handler, `_stopCallbackServer`, constructor.
- `src/tools/mcp/authPoll.js` — `runExchange` awaits `waitForAuthorizationCode()` and passes `authorizationCode` to the SDK `auth`; verified, no change.
- `src/tools/mcp/index.js` — `mcpAuthImpl` reads `readResponseStore()` and passes `authorizationCode` to the SDK `auth`; verified, no change.
- Tests: `tests/unit/mcp/authProvider.test.js`, `tests/unit/mcp/authPoll.test.js`.

## Non-goals

- No change to the SDK (`node_modules`).
- No change to the non-interactive (device) flow.
- No change to token refresh or token persistence.
