# Proposal

## Why

MCP service authentication via OAuth2 is a friction point: the agent must rediscover endpoints and infer flow state each session. The `mcp` tool currently only supports `list` and `tokens`, so the agent cannot discover OAuth endpoints, run the OAuth lifecycle, or derive auth state through the tool layer — it must rely on the SDK's implicit 401 behavior and hidden provider discovery.

## What Changes

- Add an `endpoints` action to the `mcp` tool that discovers and surfaces the OAuth endpoints (RFC 8414 / OIDC) for a named server, returning the resolved `authorization_endpoint` / `token_endpoint`.
- Add an `auth` action that orchestrates the OAuth lifecycle for a named server: check the token store, refresh if expired, run the browser/device flow only when needed, and persist — reusing the provider's existing `refreshTokens`, `redirectToAuthorization`, and `saveTokens` primitives.
- Add a `status` action that derives and reports auth state from the token store (reusing the `tokens` logic): token presence, validity, and the resulting flow state.
- Extend the `McpToolSchema` `action` enum to `list | tokens | endpoints | auth | status` and require `server` for each of the three new actions in `superRefine`.
- Wire the constructed provider instances into the `mcp` tool's runtime options so the `auth` action can access them.
- No provider-side discovery — all discovery is surfaced through the tool layer via the `endpoints` action.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-tool`: The `mcp` tool's `action` enum and dispatch are extended with `endpoints`, `auth`, and `status` actions. New requirements cover endpoint discovery (with SSRF guard and response-shape validation), OAuth lifecycle orchestration (reusing provider primitives), and auth-state derivation from the token store. The `server` field becomes REQUIRED for these three new actions.

## Impact

- `src/tools/mcp/index.js` — extend `McpToolSchema` enum + `superRefine`; add `mcpEndpointsImpl`, `mcpAuthImpl`, `mcpStatusImpl`; dispatch in `mcpImpl`; update the `mcp` tool description.
- `src/tools/index.js` — pass a `mcpProviders` map (server name → provider instance) into the `mcp` tool's runtime options.
- `src/mcp/authProvider.js` — no changes; the `refreshTokens`/`redirectToAuthorization`/`saveTokens` primitives already exist.
- `src/config/schemas/mcp.js` — no changes; `authorizationServer`/`tokenEndpoint` stay optional.
- `tests/unit/tools/mcp.test.js` — add cases for `endpoints`, `auth`, `status`.
- `docs/FEATURES.md` — document the three new actions.

## Non-goals

- No provider-side auto-discovery.
- No hardcoding endpoints in config.
- No separate `mcp auth` tool (these are actions on the existing `mcp` tool).
- No config schema changes.
