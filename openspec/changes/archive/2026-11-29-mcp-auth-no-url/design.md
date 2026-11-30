# Design

## Context

See proposal.md - Why. `mcpAuthImpl` in `src/tools/mcp/index.js` passes `provider.options?.serverUrl` to the SDK's `auth()` function, which requires it. A provider on a server without a `connection.url` yields an undefined `serverUrl`, causing the SDK to throw.

## Goals / Non-Goals

**Goals:**
- Guard `mcpAuthImpl` so a missing `serverUrl` returns a graceful error instead of throwing.
- Preserve the existing flow for servers that do have a URL.

**Non-Goals:**
- No changes to `createAuthProvider` or `src/mcp/authProvider.js`.
- No changes to the SDK itself.

## Decisions

- **Guard placement:** The guard is placed after the token/refresh/pending checks so a valid token still short-circuits before the URL check. This avoids regressing the authenticated/refresh paths.
- **Error shape:** Return `{ server, status: "error", message: "MCP server has no URL to run the OAuth flow from." }`. This matches the issue's specified shape and is consistent with the graceful-error convention used elsewhere in the tool.
- **Alternative considered:** Guarding inside `createAuthProvider` was rejected because the provider may legitimately be created without a URL and the guard belongs at the point of use (the `auth` action).

## Risks / Trade-offs

- [Existing tests exercise the `authFn` flow with providers lacking `serverUrl`] → Update those fixtures to carry a `serverUrl` so they reflect a real provider; the new guard would otherwise short-circuit them.
- [The guard changes behavior for servers without a URL] → This is the intended fix; the previous behavior (throwing) was a defect.

## Migration Plan

No migration needed. The change is a runtime guard in the `auth` action.

## Open Questions

None.
