# Proposal

## Why

The MCP OAuth code in madz carries madz-invented expiry logic that the `@modelcontextprotocol/client` SDK does not use, and `status`/`tokens` read the token store in a different shape than the provider writes it. The SDK is the source of truth for the OAuth lifecycle; the goal is a clean OAuth2 implementation with only SDK fields.

## What Changes

- Fix the token store read so `status` / `tokens` use the shape the provider writes (`store[server].tokens`), so a freshly authorized server no longer reads as `expired`.
- Remove the madz-invented expiry and refresh logic: delete `_isExpired` and `refreshTokens` and the `selectClientAuthMethod` import in `src/mcp/authProvider.js`.
- Simplify `mcpAuthImpl` by deleting the valid-token shortcut and the refresh branch; auth is handled by the SDK when the tools are loaded.
- Remove every use of `expires_at` and `issued_at` (non-SDK fields) from `mcpTokensImpl` and `mcpStatusImpl`, including the `expiresAt` output and the `expired` `flowState`. `expires_in` is the only SDK expiry field and is reported as the SDK stored it.
- Leave the `tokenEndpoint` config key in `src/config/schemas/mcp.js` in place (the strict schema would reject existing configs that set it).
- Update tests and docs to match.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-tool`: The `tokens` action no longer reports `expires_at`/`issued_at` or an `expired` validity state; it reports the SDK `expires_in` as stored and derives validity from the presence of an access token. The `auth` action no longer refreshes an expired token via madz-side `refreshTokens`; the SDK handles the OAuth lifecycle. The `status` action derives flow state without the madz-invented expiry adjustment.

## Impact

- `src/mcp/authProvider.js` — remove `_isExpired`, `refreshTokens`, `selectClientAuthMethod` import.
- `src/tools/mcp/index.js` — fix token store read in `mcpTokensImpl`/`mcpStatusImpl`, simplify `mcpAuthImpl`.
- `src/config/schemas/mcp.js` — `tokenEndpoint` key retained.
- `tests/unit/mcp/authProvider.test.js`, `tests/unit/tools/mcp.test.js`, `tests/unit/tools/mcp-auth-completion.test.js` — update/remove expiry tests, un-todo the `status` test.
- `openspec/specs/mcp-tool/spec.md`, `docs/FEATURES.md` — update expiry/refresh descriptions.

## Non-goals

- No new dependencies; uses the existing `@modelcontextprotocol/client` SDK.
- Does not touch the MCP browser OAuth completion work in #2232.
- Does not remove the `tokenEndpoint` config key.
