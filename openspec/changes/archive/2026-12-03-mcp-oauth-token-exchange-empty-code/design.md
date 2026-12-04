# Design

## Context

See proposal.md - Why. The SDK's `fetchToken` (`node_modules/@modelcontextprotocol/client/dist/public-CvV4ZHkX.mjs:1394-1399`) calls `provider.prepareTokenRequest(effectiveScope)` and, if it returns a truthy value, uses those params and ignores the `authorizationCode` argument entirely. Our `prepareTokenRequest` (`src/tools/mcp/authProvider.js:494-506`) reads the code from a module-level `responseStore` keyed by `this._responseKey`, producing an empty `code` when the key is unset or the entry is cleared.

## Goals / Non-Goals

**Goals:**
- Ensure the captured authorization code reaches the token endpoint.
- Preserve the module-level `responseStore` for backward compatibility with `readResponseStore` and `mcpAuthImpl`.
- Guard against an empty code by letting the SDK fall back to the passed `authorizationCode`.

**Non-Goals:**
- No change to the SDK (`node_modules`).
- No change to the non-interactive (device) flow.
- No change to token refresh or persistence.

## Decisions

**Store the captured code on the provider instance (`this._authorizationCode`).**
The SDK calls `prepareTokenRequest(scope)` with only `scope`; it does not forward the `authorizationCode`. Therefore the code must be persisted on the instance so `prepareTokenRequest` can read it. The callback handler inside `_startCallbackServer` sets `this._authorizationCode = code` when a valid redirect is captured, alongside writing to `responseStore`.

**`prepareTokenRequest` reads the instance first, then the store.**
Read `this._authorizationCode` first; if absent, fall back to `responseStore.get(this._responseKey)?.code`. This keeps the module-level store as a secondary source while ensuring the captured code always wins.

**Return `undefined` when no code is available.**
If no code is available, `prepareTokenRequest` returns `undefined`. The SDK then falls back to `prepareAuthorizationCodeRequest(authorizationCode, ...)` (public-CvV4ZHkX.mjs:1395-1398) and uses the passed `authorizationCode` rather than sending an empty `code`.

**Clear `this._authorizationCode` in `_stopCallbackServer`.**
Along with deleting the store entry and resetting `_responseKey`, clear `this._authorizationCode` so no stale code leaks into a subsequent flow.

**Alternatives considered:**
- Passing the code as an argument to `prepareTokenRequest` — rejected because the SDK does not forward the `authorizationCode` to `prepareTokenRequest`.
- Removing `prepareTokenRequest` entirely — rejected because it is needed to set `grant_type`, `code_verifier`, and `redirect_uri` for the browser flow.

## Risks / Trade-offs

- [Race between `_stopCallbackServer` and the exchange] → The exchange reads the code before `_stopCallbackServer` runs; the instance code is only cleared on stop, which happens after a successful exchange.
- [Stale code leaking across flows] → `_stopCallbackServer` clears `this._authorizationCode` on every stop path.
- [Code/token leakage in logs] → No logging of the code or tokens; only `hasCode: true` is logged in `authPoll.js`.
