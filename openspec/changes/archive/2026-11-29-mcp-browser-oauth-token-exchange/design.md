# Design

## Context

See proposal.md - Why. The MCP browser OAuth flow captures an authorization code in the callback server but never exchanges it for tokens, leaving the flow permanently pending. The `mcp` tool's `auth` action returns `status: "authorization-required"` and instructs the user to paste the callback URL back, but no input field or code path consumes it.

## Goals / Non-Goals

**Goals:**

- Add an optional `code` input to the `mcp` tool so the user can return the authorization code.
- Exchange the code for tokens via the SDK's `auth` primitive.
- Clear the pending state after a successful exchange so subsequent `auth` calls do not return a stale pending URL.

**Non-Goals:**

- Changing the callback server capture logic in `src/mcp/authProvider.js`.
- Reimplementing the OAuth token exchange.

## Decisions

**Reuse the SDK `auth` primitive with `authorizationCode`.** The `@modelcontextprotocol/client` `auth` function accepts an `authorizationCode` option and runs `fetchToken` to exchange the code for tokens, including PKCE verification and client authentication. This avoids duplicating the exchange logic and keeps the flow consistent with the SDK's own lifecycle. Alternative considered: calling `provider.prepareTokenRequest()` + `fetchToken` directly, which would duplicate the SDK's client-authentication negotiation.

**Stop the callback server on success.** After a successful exchange, `provider._stopCallbackServer()` is invoked so `isAuthorizationPending()` returns false. This prevents subsequent `auth` calls from returning the stale pending URL. The callback server is only stopped on success; a failed exchange leaves the flow pending so the user can retry.

**Return `authorization-required` on a failed exchange.** When the SDK `auth` does not return `"AUTHORIZED"`, the tool returns `status: "authorization-required"` rather than throwing, so a bad code does not crash the flow.

## Risks / Trade-offs

- [A code that fails to exchange leaves the flow pending] → The tool returns `authorization-required` without throwing, and the callback server remains up so the user can retry.
- [The SDK `auth` may throw on a malformed code] → The tool's existing error handling surfaces the failure gracefully; no new throw path is introduced.

## Migration Plan

No migration required. The new `code` field is optional and backward-compatible.

## Open Questions

None.
