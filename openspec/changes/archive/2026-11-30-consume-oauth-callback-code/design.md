# Design

## Context

See proposal.md - Why. The callback server in `src/mcp/authProvider.js` already captures the authorization code into the module-level `responseStore` and exposes it via `readResponseStore()`. The disconnect is entirely in `src/tools/mcp/index.js`: `mcpAuthImpl` only reads `code` from tool input, never from the store, and its pending-flow/final branches prompt the user to paste the callback URL back.

## Goals / Non-Goals

**Goals:** Make `mcpAuthImpl` consume the captured code from `readResponseStore()` and exchange it for tokens; remove the paste-back prompt.

**Non-Goals:** No change to `src/mcp/authProvider.js` (store and `readResponseStore` are correct). No change to the device flow or `prepareTokenRequest`.

## Decisions

- **Read the captured code from `readResponseStore()` in `mcpAuthImpl`.** The store already tracks the active flow's entry keyed by the active response key, so reading it returns the current flow's code, not a stale one. This is the minimal change that reconnects the store to the TUI.
- **Reuse the existing `code` branch logic.** Rather than duplicating the SDK `auth` call, the captured code is folded into the same `authorizationCode` exchange path. When a captured code is present, the SDK `auth` is invoked with `authorizationCode` and `_stopCallbackServer()` is called on success.
- **Handle `readResponseStore()` returning `undefined`.** When no active flow or no code is present, fall through to the existing pending/redirect behavior without throwing.
- **Update the user-facing messages.** The pending-flow and final branches instruct the user to open the authorization URL in the browser only, since the callback server captures the code directly. The `authorizationUrl` field remains surfaced.

## Risks / Trade-offs

- [A captured code may be read for a flow that is not the current one] → `readResponseStore()` keys on the active response key, so only the current flow's entry is returned.
- [The code may be consumed before the user completes the flow] → The code is only present in the store after the callback server captures a redirect; reading it before then returns `undefined` and the flow falls through gracefully.

## Migration Plan

No migration. The change is confined to the tool layer and its tests.

## Open Questions

None.
