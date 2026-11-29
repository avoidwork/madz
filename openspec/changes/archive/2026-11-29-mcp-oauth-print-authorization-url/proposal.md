# Proposal

## Why

The MCP OAuth browser flow currently surfaces the authorization URL through the clarify/interrupt bridge, which pauses the agent graph via LangGraph's `interrupt()` and requires a checkpointer. A silent poller in the TUI then watches the response store and resumes the paused agent when the callback server captures the code. User feedback indicates this machinery is unnecessary — the user simply needs the authorization URL printed so they can visit it directly, rather than pausing the graph and waiting for the callback server.

## What Changes

- **Print the authorization URL directly** in `redirectToAuthorization` (`src/mcp/authProvider.js`) instead of routing it through the `clarify()`/interrupt bridge. The URL is surfaced via a structured `logger.info` call.
- **Remove the graph pause** — drop the `getConfig()?.configurable` early-return guard and the `getConfig` dependency from `@langchain/langgraph`, since the flow no longer pauses the graph or requires a checkpointer.
- **Remove the TUI silent poller** — delete `oauthPollRef` and the `useEffect` in `src/tui/conversationArea.js` that polls the response store and calls `resumeClarify`. Remove the now-unused `readResponseStore` import.
- **Preserve the callback server** — the ephemeral callback server and its `_startCallbackServer`/`_stopCallbackServer` lifecycle remain, because the captured authorization code is still needed to exchange for tokens via `prepareTokenRequest`.
- **Update tests** — assert `redirectToAuthorization` prints the URL and does not invoke `clarify()`; confirm the poller is no longer registered; exercise the end-to-end browser flow.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-oauth-browser-flow`: The "Authorization URL surfaced via interrupt bridge" requirement changes to surface the URL by direct print rather than a clarification interrupt. The "Silent poller resumes the graph" requirement is removed, since the graph no longer pauses and the poller becomes dead code.

## Impact

- `src/mcp/authProvider.js` — `redirectToAuthorization` browser-flow branch; remove `getConfig` import.
- `src/tui/conversationArea.js` — remove `oauthPollRef`, the poller `useEffect`, and the `readResponseStore` import.
- `src/tools/mcp/index.js` — `mcpAuthImpl` call site; token-persistence check remains valid.
- `tests/unit/mcp/authProvider.test.js`, `tests/unit/tui/conversationArea.test.js`, `tests/integration/mcp/authProvider.test.js`.
- No new npm packages expected.

## Non-goals

- Not removing the `clarify` tool itself (`src/tools/clarify/index.js`) — it is used elsewhere and remains.
- Not changing the non-browser (device) OAuth flow.
- Not altering token persistence or the token store format.
- Not changing the callback server's code-capture or state-validation behavior.
