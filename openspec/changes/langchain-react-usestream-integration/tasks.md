# Tasks

## 1. Stream Adapter Core

- [ ] 1.1 Create `src/web/streamAdapter.js` with `createStreamAdapterState()` and `foldStreamEvent(state, event)` implementing message chunk accumulation, tool-call mapping, and terminal-event finalization; verify with `tests/unit/web/streamAdapter.test.js` cases for chunk accumulation, tool calls, and terminal events (`node --test tests/unit/web/streamAdapter.test.js`).
- [ ] 1.2 Add defensive handling for malformed/partial/unknown events in `foldStreamEvent` (state unchanged, no throw); verify with malformed-event test cases in `tests/unit/web/streamAdapter.test.js`.
- [ ] 1.3 Implement custom state projections (`projectTodos`, `projectSubagentStatus`) with incremental merge semantics exposed via `values`; verify with projection tests covering merge-by-id, empty stream, and post-terminal-event ignoring in `tests/unit/web/streamAdapter.test.js`.

## 2. Subagent Discovery

- [ ] 2.1 Implement `foldSubagentEvent(state, event)` and `createSubagentSnapshot(state)` producing a `SubagentDiscoverySnapshot`-compatible shape mirroring `src/tui/subagentStore.js` fields; verify with lifecycle tests (spawn → running, completion → done/error, concurrent namespaces independent) in `tests/unit/web/subagentDiscovery.test.js`.
- [ ] 2.2 Add defensive snapshot parsing (partial events yield defaults / unchanged snapshot, no throw); verify with partial-event and completion-during-read test cases in `tests/unit/web/subagentDiscovery.test.js`.

## 3. madz-web Example & Documentation

- [ ] 3.1 Create the `madz-web/` example directory with `package.json` (declaring `@langchain/react` v2.0+ and `@langchain/langgraph-sdk` as its own dependencies), a JSDoc-typed React component demonstrating `useStream` message rendering, `stream.subagents`, and `stream.values`; verify the example files exist and reference the adapter's documented shapes.
- [ ] 3.2 Write `madz-web/README.md` covering setup, hook usage, subagent discovery, custom state projections, and security considerations (CORS, no credentials in stream payloads, XSS prevention); verify all five sections are present and the core `package.json` dependencies are unchanged.

## 4. Integration Verification

- [ ] 4.1 Run the new test files plus lint and confirm no secrets in adapter/example sources; verify `node --test tests/unit/web/` passes, `npm run lint` passes, and a grep for credential patterns over `src/web/streamAdapter.js` and `madz-web/` finds nothing.

## Workflow follow-up

- Archive the change with spec sync after implementation and audit pass.