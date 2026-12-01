## Why

After the `mcp` tool `auth` action returns an `authorizationUrl` and the user completes the browser flow, the TUI never shows a completed or failed state. `startBackgroundPoll` only logs poll failures; Copilot's flow, by contrast, surfaces "GitHub Copilot authenticated." (issue #2232).

## What Changes

- `startBackgroundPoll` reports the poll result (`server`, `ok`, `error`) to a caller-supplied `onAuthComplete` callback on success and failure; the existing `logger.warn` on failure is kept.
- `src/tools/index.js` passes the notifier through the `mcpImpl` options.
- `src/tui/app.js` registers a handler that adds a system message on success and failure, and unregisters it on unmount.
- Tests: the completion-hook test loses `todo`; a TUI test covers the success and failure messages.

Out of scope (issue #2233): expiry logic, `_isExpired`, `refreshTokens`, the token-store read, `status`/`tokens`, the poll interval, adapter handling.

## Capabilities

### New Capabilities

### Modified Capabilities

- `mcp-oauth-browser-flow`: the completion of the browser-flow poll is reported to the caller and shown in the TUI.

## Impact

- `src/tools/mcp/index.js`, `src/tools/index.js`, `src/tui/app.js`, new `src/mcp/authNotify.js`
- `tests/unit/tools/mcp-auth-completion.test.js`, `tests/unit/tui/app.test.js`
