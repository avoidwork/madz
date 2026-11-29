# Design

## Context

See proposal.md - Why. The `mcp` tool (`src/tools/mcp/index.js`) dispatches on an `action` enum (`list` | `tokens`) in `mcpImpl`. The `McpToolSchema` is a flat zod object with per-action requirements enforced in `superRefine`. The built-in OAuth provider (`src/mcp/authProvider.js`) already implements `refreshTokens`, `redirectToAuthorization`, and `saveTokens`, and is constructed per-server in `src/tools/index.js` via `createAuthProvider`. The config schema (`src/config/schemas/mcp.js`) keeps `authorizationServer`/`tokenEndpoint` optional.

## Goals / Non-Goals

- **Goals:** Add `endpoints`, `auth`, and `status` actions to the `mcp` tool; require `server` for each; surface discovery through the tool layer; reuse provider primitives for the OAuth lifecycle.
- **Non-Goals:** No provider-side discovery; no config schema changes; no separate `mcp auth` tool.

## Decisions

### 1. Extend the existing `action` enum rather than add a new tool
The `mcp` tool already dispatches on `action` per #2175. Adding three actions to the existing enum keeps the tool surface cohesive and avoids a second tool. The `McpToolSchema` enum becomes `["list", "tokens", "endpoints", "auth", "status"]`, and `superRefine` requires `server` for `tokens`, `endpoints`, `auth`, and `status` (all but `list`).

### 2. `endpoints` performs discovery in the tool layer, not the provider
The issue explicitly rejects provider-side discovery because it hides the endpoint information from the agent. `mcpEndpointsImpl` fetches `/.well-known/oauth-authorization-server` (RFC 8414) for the server's origin, falling back to `/.well-known/openid-configuration` (OIDC). It validates the discovery URL is within the configured server's origin (SSRF guard) and validates the response shape (both endpoints present and valid URLs). It returns `{ server, authorizationEndpoint, tokenEndpoint }`.

### 3. `auth` orchestrates the lifecycle by reusing provider primitives
`mcpAuthImpl` looks up the provider instance for the named server (from a `mcpProviders` map passed in runtime options), checks the token store, calls `refreshTokens` when expired, and calls `redirectToAuthorization` only when no valid token remains. It does not reimplement refresh/redirect/save — it delegates to the provider's existing primitives.

### 4. `status` reuses the `tokens` logic
`mcpStatusImpl` derives auth state by reusing `mcpTokensImpl` (token presence, validity) and maps it to a flow state (`authenticated` / `expired` / `no-token`). This avoids duplicating the token-store read and expiry logic.

### 5. Wire provider instances into the `mcp` tool
`src/tools/index.js` constructs a provider per server via `createAuthProvider`. The `mcp` tool's runtime options currently receive `mcpConfig`, `mcpAdapters`, and `tokenStorePath`. We add a `mcpProviders` map (server name → provider instance) so the `auth` action can access the constructed provider. The provider instances are already built in the server loop; we collect them into a map keyed by server name.

## Risks / Trade-offs

- [Off-origin discovery URL] → Validate the discovery URL is within the configured server's origin before fetching (SSRF guard).
- [Malformed discovery response] → Validate the response shape (both endpoints present and valid URLs) and return a graceful error.
- [No provider instance for a server] → The `auth` action returns a graceful error when no provider is available for the named server.
- [Browser flow requires user interaction] → The `auth` action surfaces the flow via the provider's `redirectToAuthorization`, which already bridges to the `clarify`/interrupt mechanism; the action reports that authorization is required when the flow cannot complete.

## Migration Plan

No data migration. The token store format is unchanged. The new actions are additive to the `mcp` tool's `action` enum.

## Open Questions

None.
