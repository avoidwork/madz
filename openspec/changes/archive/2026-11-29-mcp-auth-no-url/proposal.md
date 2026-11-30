# Proposal

## Why

The MCP `auth` tool throws when a server has no URL instead of returning a graceful error. `mcpAuthImpl` passes `provider.options?.serverUrl` to the SDK's `auth()`, which requires it. A provider on a server without a `connection.url` yields an undefined `serverUrl`, causing the SDK to throw rather than returning a user-friendly error.

## What Changes

- Guard `mcpAuthImpl` in `src/tools/mcp/index.js` before invoking `authFn`: if `provider.options?.serverUrl` is missing, return a structured error object `{ server, status: "error", message: "MCP server has no URL to run the OAuth flow from." }` instead of letting the SDK throw.
- Add a unit test in `tests/unit/tools/mcp.test.js` that invokes `mcpAuthImpl` with a provider lacking `serverUrl` and asserts a graceful error is returned rather than an exception.
- Update existing `mcpAuthImpl` test fixtures that exercise the `authFn` flow to carry a `serverUrl`, so they reflect a real provider.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-tool`: The `action: "auth"` requirement is extended so that a server without a URL returns a graceful error rather than throwing inside the SDK.

## Impact

- `src/tools/mcp/index.js` — `mcpAuthImpl` guard.
- `tests/unit/tools/mcp.test.js` — new test and updated fixtures.

## Non-goals

- No changes to `createAuthProvider` or `src/mcp/authProvider.js`.
- No changes to the SDK itself.
- No changes to other MCP tools or actions.
