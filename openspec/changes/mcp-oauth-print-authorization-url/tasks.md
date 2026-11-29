# Tasks

## 1. Print Authorization URL Directly

- [ ] 1.1 In `src/mcp/authProvider.js`, replace the `clarify()` call in the browser-flow branch of `redirectToAuthorization` with a direct structured `logger.info` of `authorizationUrl.href`, and remove the dynamic `import("../tools/clarify/index.js")`. Verify the unit test in `tests/unit/mcp/authProvider.test.js` asserts `redirectToAuthorization` prints the URL and does not invoke `clarify()`.
- [ ] 1.2 Remove the `getConfig()?.configurable` early-return guard and the `getConfig` import from `@langchain/langgraph` in `src/mcp/authProvider.js`. Verify the flow no longer depends on graph config / checkpointer and the non-browser (device) flow still works.

## 2. Remove TUI Silent Poller

- [ ] 2.1 In `src/tui/conversationArea.js`, remove `oauthPollRef` and the `useEffect` that polls the response store and calls `resumeClarify`. Verify the poller is no longer registered.
- [ ] 2.2 Remove the now-unused `readResponseStore` import from `../mcp/authProvider.js` in `src/tui/conversationArea.js` if no longer referenced. Verify `resumeClarify` remains for legitimate user-answer resumes (line ~514).

## 3. Update Call Site

- [ ] 3.1 In `src/tools/mcp/index.js`, verify `mcpAuthImpl` still surfaces the authorization URL correctly and that the token-persistence check works without the graph pause. Verify the `redirectToAuthorization` call site remains correct.

## 4. Tests

- [ ] 4.1 Update `tests/unit/mcp/authProvider.test.js` to assert `redirectToAuthorization` prints the URL and does not invoke `clarify()`; adjust tests that assumed the graph-config guard. Verify `npm run test` passes for the authProvider suite.
- [ ] 4.2 Add a test in `tests/unit/tui/conversationArea.test.js` confirming the OAuth poller is no longer registered. Verify the test passes.
- [ ] 4.3 Update `tests/integration/mcp/authProvider.test.js` to exercise the end-to-end browser flow and confirm the agent does not pause on the graph. Verify the integration test passes.

## 5. Verification

- [ ] 5.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all pass with no regressions.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
