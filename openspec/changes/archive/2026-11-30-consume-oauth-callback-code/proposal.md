# Proposal

## Why

The MCP OAuth browser flow captures the authorization code and state via the callback URL in `src/mcp/authProvider.js` (`_startCallbackServer`) and writes them to the module-level `responseStore`, readable through `readResponseStore()`. However, `mcpAuthImpl` in `src/tools/mcp/index.js` never consumes this captured code — it only reads `code` from the tool input `McpToolSchema.code`, which the TUI/user never supplies. The flow instead prompts the user to paste the callback URL back, which they will not do. The callback store is disconnected from the TUI, so the browser flow can never complete.

## What Changes

- `mcpAuthImpl` reads the captured authorization code from `readResponseStore()` instead of relying solely on tool input.
- When a captured code is present, the SDK `auth` is called with `authorizationCode` (reusing the existing `code` branch logic) and the callback server is stopped on success.
- The pending-flow and final-branch messages no longer instruct the user to paste the callback URL back; they instruct the user to open the authorization URL in the browser only, since the callback server captures the code directly.
- Add a regression test verifying a captured callback code is consumed from `readResponseStore()` and exchanged for tokens without requiring the user to paste the URL back.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-tool`: The `action: "auth"` orchestration requirement is updated so the OAuth lifecycle consumes the captured authorization code from the callback response store (via `readResponseStore()`) rather than only from tool input, and no longer prompts the user to paste the callback URL back.

## Impact

- `src/tools/mcp/index.js` — `mcpAuthImpl` reads the captured code from `readResponseStore()` and exchanges it; remove the paste-back prompt.
- `tests/unit/tools/mcp.test.js` — add a regression test.
- No change to `src/mcp/authProvider.js` — the store and `readResponseStore` already exist and are correct.

## Non-goals

- No change to the callback server, token store, or `prepareTokenRequest`.
- No change to the device flow.
