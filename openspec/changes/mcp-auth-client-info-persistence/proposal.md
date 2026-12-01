# Proposal

## Why

The MCP `auth` action registers a dynamic client with the server, but `LangChainOAuthClientProvider.saveClientInformation()` only stores the client info in memory. On restart the registered client_id is lost, so the SDK re-registers on every fresh process and the token store never contains the client data. This causes servers requiring Dynamic Client Registration (e.g., base44) to reject the hardcoded client_id with `invalid_client`.

## What Changes

- `saveClientInformation()` will persist the registered client info to the token store (`memory/mcp_auth.json`), keyed by server name, alongside tokens.
- `_loadTokens()` will restore `this._clientInformation` from the store entry for the server name, mirroring how tokens are restored.
- `clientInformation()` will return the loaded value so the SDK reuses the registered client_id instead of re-registering.
- Add a regression test verifying client info survives a simulated restart.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-auth-provider`: The "OAuth tokens persist across restarts" behavior is extended so registered client information (including the dynamic client_id) also persists across restarts and is loaded back on startup, preventing re-registration on every fresh process.

## Impact

- `src/mcp/authProvider.js` — `saveClientInformation()`, `_loadTokens()`, `_persistTokens()`, `clientInformation()`.
- `memory/mcp_auth.json` — now stores client info keyed by server name alongside tokens.
- Regression test in the project's test directory.

## Non-goals

- No changes to the `mcp` tool orchestration in `src/tools/mcp/index.js`; the SDK calls `provider.saveClientInformation()` after DCR, so the fix belongs in the provider.
- No changes to token storage semantics beyond adding client info to the same keyed store structure.
