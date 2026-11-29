# Design

## Context

See proposal.md - Why. The `mcp` tool (`src/tools/mcp/index.js`) is a single-purpose enumerator with no `action` key. The token store is `memory/mcp_auth.json`, keyed by server name (confirmed in `src/mcp/authProvider.js` `_loadTokens`). The `action`-dispatch pattern to mirror is in `src/tools/code/code.js` (`CodeToolSchema` with `superRefine`, `codeImpl` branching on `action`), `src/tools/image/index.js`, and `src/tools/git/index.js`.

## Goals / Non-Goals

**Goals:** Redesign the `mcp` tool to dispatch on an `action` enum (`list` | `tokens`). Add a `tokens` action that reads the token store keyed by server name and reports auth status. Preserve existing enumeration as `action: "list"`.

**Non-Goals:** No new OAuth flow logic; token validity is read-only (no refresh triggered by the tool). No changes to `src/mcp/authProvider.js` behavior. No changes to the MCP adapter wiring beyond passing the token store path.

## Decisions

### Decision 1: Single flat schema with `superRefine` (not top-level `oneOf`)

The schema is a single flat zod object with `action` (enum `["list", "tokens"]`) plus `server` (optional string). Per-action requirements are enforced in `superRefine`. This keeps the serialized JSON schema a plain object rather than a top-level `oneOf`, which GitHub Copilot rejects. Mirrors `CodeToolSchema` in `src/tools/code/code.js`.

- **Alternative rejected:** Top-level `oneOf` discriminated union — rejected because Copilot rejects it.

### Decision 2: `server` required for `tokens`, optional for `list`

`server` is optional only for `action: "list"` and REQUIRED for `action: "tokens"`. There is no use case for retrieving every service's tokens at once; a token is always scoped to one server. Enforced in `superRefine`.

- **Alternative rejected:** Making `server` optional for `tokens` (returning every service's tokens) — rejected because there is no use case for all services' tokens at once.

### Decision 3: `mcpImpl` branches on `action`; enumeration moves to `mcpListImpl`

`mcpImpl` branches on `action`: `tokens` → `mcpTokensImpl`, otherwise → `mcpListImpl`. The existing enumeration logic moves into `mcpListImpl` unchanged. Existing callers that pass `{}` (no `action`) default to `list`.

### Decision 4: Token store path injectable via `options.tokenStorePath`

`mcpTokensImpl` reads the token store from `options.tokenStorePath` (default `memory/mcp_auth.json`), so tests can point at a temp file without touching the real store. The path is passed through from `src/tools/index.js` runtime options.

### Decision 5: Token validity mirrors `authProvider._isExpired`

Validity uses `expires_at` (epoch seconds) or `expires_in` (seconds from `issued_at`), mirroring `src/mcp/authProvider.js` `_isExpired`. When neither is available, the token is treated as not expired.

### Decision 6: Access token value surfaced only when explicitly requested

The `tokens` action returns the access token value to the agent, but it is not logged at the structured-log level. Refresh token presence is reported, not the value (security).

## Risks / Trade-offs

- [Access token value is sensitive] → Do not log it at structured-log level; only surface it in the tool result when explicitly requested.
- [Token store may be missing or malformed] → `mcpTokensImpl` handles missing/malformed store gracefully, returning a "no token" result without throwing.
- [Existing callers pass `{}` without `action`] → `mcpImpl` defaults to `list`, preserving backward compatibility.

## Migration Plan

Backward-compatible: existing `mcpImpl({})` calls continue to enumerate. The `action` enum is additive; no config or data migration required.

## Open Questions

None.
