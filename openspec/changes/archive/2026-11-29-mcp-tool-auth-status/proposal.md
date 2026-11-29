# Proposal

## Why

The `mcp` tool is a single-purpose enumerator with no `action` key, so it does not match the `action`-dispatch pattern used across the rest of the tool suite (`code`, `image`, `git`, `cron`, `webhook`, `process`, `browser`, `yaml`, `discovery`). It also cannot surface MCP auth status or token store contents, so the agent must reconstruct config and infer OAuth flow state each session, and cannot retrieve a server's access token for reuse elsewhere without reading `memory/mcp_auth.json` directly.

## What Changes

- Redesign the `mcp` tool to dispatch on an `action` enum (`list` | `tokens`), matching the established tool pattern.
- Add a `tokens` action that reads `memory/mcp_auth.json` keyed by server name and reports per-server token presence, validity (not expired), the access token value, refresh-token presence, and `expires_at`/`expires_in`.
- Preserve the existing enumeration behavior as `action: "list"`.
- Enforce per-action requirements in `superRefine` (single flat schema, no top-level `oneOf` which Copilot rejects). `server` is optional only for `list` and REQUIRED for `tokens`.
- Move the existing enumeration logic into `mcpListImpl`; add `mcpTokensImpl` for token retrieval. `mcpImpl` branches on `action`.
- Update the `mcp` tool `description` to document both actions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-tool`: The `mcp` tool gains an `action` enum (`list` | `tokens`). The existing enumeration behavior is preserved as `action: "list"`. A new `tokens` action retrieves auth status and token store contents for a single named server, with `server` required for `tokens` and optional for `list`.

## Impact

- `src/tools/mcp/index.js` — redesign schema + dispatch, add `mcpTokensImpl`, move enumeration to `mcpListImpl`.
- `src/tools/index.js` — pass the token store path into the `mcp` tool's runtime options.
- `tests/unit/tools/mcp.test.js` — update existing tests for `action` dispatch; add schema and `mcpTokensImpl` tests.
- No new dependencies. No changes to `src/mcp/authProvider.js` behavior.

## Non-goals

- No new OAuth flow logic; token validity is read-only (no refresh triggered by the tool).
- No changes to the MCP adapter wiring beyond passing the token store path.
- No changes to `src/mcp/authProvider.js` behavior.
