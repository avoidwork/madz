# Proposal

## Why

The MCP browser OAuth flow is a dead end: after the user authorizes in the browser, the callback server captures the authorization code but it is never exchanged for tokens, leaving the user permanently stuck in a pending state. The `mcp` tool's `auth` action returns `status: "authorization-required"` and tells the user to "paste the callback URL back", but no input field or code path consumes the pasted value.

## What Changes

- Add an optional `code` field to `McpToolSchema` so the `mcp` tool can accept the authorization code back from the user.
- In `mcpAuthImpl`, when a `code` is supplied, invoke the SDK `auth` with `authorizationCode` to exchange it for tokens via `fetchToken`.
- On successful exchange, stop the callback server so `isAuthorizationPending()` returns false and subsequent `auth` calls do not return a stale pending URL.
- Return `status: "authenticated"` on successful exchange and `authorization-required` on a failed exchange.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-tool`: The `action: "auth"` behavior changes to accept an optional authorization `code` and exchange it for tokens, completing the browser OAuth flow instead of returning a stale pending URL.

## Impact

- `src/tools/mcp/index.js` — `McpToolSchema` gains a `code` field; `mcpAuthImpl` gains the code-exchange path.
- `tests/unit/tools/mcp.test.js` — new tests for the code-exchange path and schema acceptance.
- No changes to `src/mcp/authProvider.js`; the callback server capture logic is unchanged.

## Non-goals

- Changing the callback server capture logic in `src/mcp/authProvider.js`.
- Reimplementing the OAuth token exchange; the SDK's `auth` primitive is reused.
