# Design

## Context

See proposal.md - Why. The MCP OAuth browser flow in `src/mcp/authProvider.js` currently surfaces the authorization URL through the clarify/interrupt bridge, which pauses the agent graph via LangGraph's `interrupt()` and requires a checkpointer. A silent poller in `src/tui/conversationArea.js` watches the response store and resumes the paused agent when the callback server captures the code.

## Goals / Non-Goals

**Goals:**
- Print the authorization URL directly to the user in `redirectToAuthorization`, removing the clarify/interrupt bridge.
- Remove the graph pause and the checkpointer requirement from the OAuth flow.
- Remove the TUI silent poller and its resume-on-callback logic.
- Preserve the callback server's code capture so `prepareTokenRequest` can still exchange the code for tokens.

**Non-Goals:**
- Not removing the `clarify` tool itself — it is used elsewhere.
- Not changing the non-browser (device) OAuth flow.
- Not altering token persistence or the token store format.
- Not changing the callback server's code-capture or state-validation behavior.

## Decisions

**Decision 1: Surface the URL via `logger.info` instead of `clarify()`.**
The authorization URL is already logged in the browser-flow branch. We replace the `clarify()` call with a direct structured log of `authorizationUrl.href` via `logger.info`, so the user sees the URL without pausing the graph. The `clarify` tool remains for other uses.

**Decision 2: Remove the `getConfig()?.configurable` guard and the `getConfig` import.**
The guard exists only because `clarify()` throws outside a graph. Since the flow no longer pauses the graph, the guard and the `@langchain/langgraph` `getConfig` import are removed. The non-browser (device) flow is unaffected.

**Decision 3: Preserve the callback server lifecycle.**
The ephemeral callback server (`_startCallbackServer` / `_stopCallbackServer`) is retained because the captured authorization code is still needed to exchange for tokens via `prepareTokenRequest`. Only the graph pause and the TUI poller are removed.

**Decision 4: Remove the TUI poller and unused imports.**
`oauthPollRef` and the poller `useEffect` are removed from `src/tui/conversationArea.js`. The `readResponseStore` import is removed if no longer referenced. `resumeClarify` remains for legitimate user-answer resumes (line ~514).

## Risks / Trade-offs

- [Removing the graph pause changes the UX from a blocking prompt to a printed URL] → The user visits the URL directly; the flow continues without pausing. This is the intended simplification per user feedback.
- [The callback server must still capture the code for token exchange] → The callback server lifecycle is preserved; only the clarify bridge and poller are removed.
- [Unused imports left behind after removing the poller] → Verify `readResponseStore` is no longer referenced in `conversationArea.js` before removing the import.

## Migration Plan

No data migration. The change is a code simplification; the token store format is unchanged. Rollback is a revert of the feature branch.

## Open Questions

None.
