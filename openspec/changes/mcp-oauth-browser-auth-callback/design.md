# Design

## Context

See proposal.md - Why. The mcp OAuth browser flow is broken because `_stopCallbackServer()` in `src/mcp/authProvider.js` tears down the PKCE/client state on cancellation/timeout, and `mcpAuthImpl` in `src/tools/mcp/index.js` short-circuits at `isAuthorizationPending()` and instructs the user to paste the callback URL back as a chat message, which collides with the harness.

## Goals / Non-Goals

**Goals:**
- Preserve `_codeVerifier`, `_state`, and `_clientInformation` across `_stopCallbackServer()` so a re-invoked auth can complete the exchange.
- Make `mcpAuthImpl` complete the exchange from `readResponseStore()` when a code has been captured, instead of returning a stale pending URL.
- Remove the paste-as-message instruction.

**Non-Goals:**
- Changing the callback server bind host/port configuration (the `callbackHost: 0.0.0.0` container scenario).
- Altering the device (non-interactive) OAuth flow.
- Changing the token store format or persistence.

## Decisions

**Decision 1: Preserve flow state in `_stopCallbackServer`.**
The current implementation resets `_codeVerifier`, `_state`, `_authorizationUrl`, and `activeResponseKey` (lines 465-468). The fix removes those resets, keeping only the listener close and `responseStore.delete(this._responseKey)`. This preserves the state needed to complete a re-invoked exchange.
- *Alternative considered:* Re-issuing the SDK auth lifecycle on re-invocation. Rejected because it regenerates the PKCE challenge and invalidates the code the user is about to submit.

**Decision 2: Complete the exchange from `readResponseStore()` in `mcpAuthImpl`.**
Before returning the pending URL, check `readResponseStore()` for a captured code. If present, run the exchange via `authFn(provider, { authorizationCode })`, mirroring the existing `code` branch. This makes the callback server the primary path — the browser redirects to it, it captures the code, and the exchange completes automatically.
- *Alternative considered:* Requiring the user to paste the code. Rejected because it collides with the harness (cancels the in-flight tool call).

**Decision 3: Ensure exchange completes before teardown.**
The exchange path runs to completion before `_stopCallbackServer()` is invoked, so the preserved state is not torn down mid-exchange.

## Risks / Trade-offs

- [Stale flow state leaks into a subsequent flow] → `_startCallbackServer()` regenerates `_state` and `activeResponseKey` on each new flow, so a genuinely new flow starts fresh; the preserved state only survives within the same flow's lifecycle.
- [A cancelled flow leaves the provider reporting pending] → `isAuthorizationPending()` still requires `_callbackServer` to be listening; once the server stops, the flow is no longer reported pending even though the state is preserved for a re-invoked exchange.
