# Proposal

## Why

The MCP refresh token path in `LangChainOAuthClientProvider.refreshTokens` hardcodes `client_secret_post` client authentication, sending `client_id`/`client_secret` in the request body. This is inconsistent with the `@modelcontextprotocol` SDK's own negotiation, which uses `selectClientAuthMethod` to prefer `client_secret_basic` (HTTP Basic) when the server requires it. A server requiring Basic auth for refresh would reject the custom path, causing refresh to fail.

## What Changes

- `src/mcp/authProvider.js` `refreshTokens` now negotiates the client auth method via the SDK's `selectClientAuthMethod` instead of hardcoding `client_secret_post`.
- When `client_secret_basic` is selected, `client_id`/`client_secret` are sent as an `Authorization: Basic <base64>` header rather than in the body.
- When `client_secret_post` is selected, `client_id`/`client_secret` continue to be sent in the body.
- When `none` is selected (public client, no secret), only `client_id` is sent in the body.
- Unit tests in `tests/unit/mcp/authProvider.test.js` cover both `client_secret_basic` and `client_secret_post` refresh paths.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-auth-provider`: the "Refresh token rotation is persisted" requirement is updated to require the refresh path to negotiate the client auth method consistently with the SDK, preferring `client_secret_basic` when the server requires it.

## Impact

- `src/mcp/authProvider.js` — `refreshTokens` method.
- `tests/unit/mcp/authProvider.test.js` — new unit tests.
- No dependency changes; `selectClientAuthMethod` is already exported by `@modelcontextprotocol/client`.
- Behavior change: for a confidential client with no dynamic-registration hint, the default auth method becomes `client_secret_basic` (matching the SDK) instead of `client_secret_post`.

## Non-goals

- No change to the SDK's own `auth` lifecycle or to `mcpAuthImpl` orchestration in `src/tools/mcp/index.js`.
- No change to the `@modelcontextprotocol` dependency.
- No change to the token store format or persistence.
