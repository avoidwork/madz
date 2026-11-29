# Design

## Context

See proposal.md - Why. The MCP OAuth2 browser flow in `src/mcp/authProvider.js` runs an ephemeral callback server that is never stopped in production, has a dead `_callbackTimeout`, returns the globally-latest response store entry, and binds to `0.0.0.0` while advertising a `localhost` redirect URL. The TUI silent poller in `src/tui/conversationArea.js` reads the store and resumes the graph.

## Goals / Non-Goals

**Goals:**
- Stop the callback server deterministically on every exit path (success, cancel, timeout, error).
- Make the documented callback timeout real.
- Scope response store reads to the current flow.
- Bind to loopback by default and align the redirect URL.
- Handle request-time errors and only send `code_verifier` when PKCE is in use.

**Non-Goals:**
- Changing the non-interactive (device) flow.
- Changing the token store persistence format.
- Adding a new OAuth provider or flow type.

## Decisions

### 1. Stop the server via `try/finally` around `clarify()`

In `redirectToAuthorization`, wrap the `clarify()` call in a `try/finally` that invokes `await this._stopCallbackServer()`. The `finally` runs on both the success and cancel paths. Because `clarify()` uses LangGraph's `interrupt()` (which throws a `GraphInterrupt` control-flow signal), the `finally` must not swallow that signal — it only stops the server and rethrows naturally. Alternative considered: stopping the server inside `prepareTokenRequest` — rejected because that runs later and does not cover the cancel path.

### 2. Enforce the timeout with a real timer

In `_startCallbackServer`, start a `setTimeout` for `this._callbackTimeout` ms. On fire, stop the server and clear the store entry (or write a timeout error entry). Clear the timer on normal completion (in `_stopCallbackServer`) so it cannot fire after the server is already closed. Call `timer.unref()` so the timer does not keep the process alive. Alternative considered: relying on the TUI poller's own timeout — rejected because the poller has no timeout and the server would still leak.

### 3. Scope response store reads to the current flow

Change `readResponseStore()` to return the entry for the current flow's `_responseKey`. Since `readResponseStore()` is a module-level export used by the TUI poller, expose the current flow's key so the poller can read the right entry. The provider already tracks `_responseKey`; the poller should read the entry for the active flow. Alternative considered: keying the store per server — rejected as over-engineering for the current single-flow model.

### 4. Bind to loopback by default

Bind to `127.0.0.1` by default so the unauthenticated callback endpoint is not exposed to the network. Preserve a configurable bind host (e.g., `callbackHost`) so a container scenario can still bind to all interfaces when explicitly configured. The redirect URL is derived from the bound address so it stays consistent.

### 5. Persistent error handler

Keep the pre-listen `once("error", reject)` for the listen failure path, and add a persistent `server.on("error", ...)` handler that logs request-time errors without crashing.

### 6. Conditional `code_verifier`

Only set `code_verifier` in `prepareTokenRequest` when `this._codeVerifier` is present.

## Risks / Trade-offs

- [Changing the bind address may break the container scenario] → Provide a configurable bind host so the container case can opt into all-interface binding.
- [A late timer firing after the server is stopped] → Clear the timer in `_stopCallbackServer` and `unref()` it.
- [Scoping the store read may break existing tests that call `readResponseStore()` with no args] → Preserve a default that returns the current flow's entry; update tests to exercise the new contract.

## Migration Plan

No data migration. Deploy by merging the PR; the callback server lifecycle is internal to the auth flow.

## Open Questions

None.
