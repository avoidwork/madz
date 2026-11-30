# Design

## Context

See proposal.md - Why. The `_stopCallbackServer` method in `src/mcp/authProvider.js` currently clears `_callbackTimer`, closes `_callbackServer`, deletes `_responseKey`, and clears `activeResponseKey`, but leaves `_codeVerifier`, `_state`, and `_authorizationUrl` set. This is a latent state leak that becomes real once a completion path (Issue #2194) is added.

## Goals / Non-Goals

**Goals:**
- Reset all per-flow state in `_stopCallbackServer` so no stale state leaks into a subsequent flow.
- Add a unit test verifying the reset behavior.

**Non-Goals:**
- No change to the completion path (Issue #2194) or token exchange logic.
- No change to non-browser flow behavior.

## Decisions

- **Reset `_codeVerifier`, `_state`, and `_authorizationUrl` in `_stopCallbackServer`.** These are all per-flow state set during the browser flow (`saveCodeVerifier`, `_startCallbackServer`, `redirectToAuthorization`). Clearing them alongside the existing `_callbackServer` / `_responseKey` resets makes the stop path fully idempotent and leak-free.
  - *Alternative considered:* Only reset `_codeVerifier`. Rejected because `_state` and `_authorizationUrl` are also per-flow and would remain stale, leaving the same class of leak.
- **`_startCallbackServer` regenerates `_state` on each new flow** and `redirectToAuthorization` regenerates `_authorizationUrl`, so clearing them on stop is safe — no existing test relies on these persisting across a stop.

## Risks / Trade-offs

- [Clearing `_state` could affect the "does not resume a new flow with a stale entry" test] → Mitigation: that test calls `_startCallbackServer` again, which regenerates `_state`; verified by running the test suite.
- [No behavioral change to `isAuthorizationPending` gating] → Mitigation: clearing `_codeVerifier` is consistent with the existing gate on `_callbackServer && _codeVerifier`; the pending check already returns `false` after stop.

## Migration Plan

No migration needed — this is a bug fix with no API or data changes. Rollback is a revert of the single commit.
