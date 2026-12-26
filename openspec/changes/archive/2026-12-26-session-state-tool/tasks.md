# Tasks

## 1. Implement the state action

- [ ] 1.1 Create `src/tools/session/state.js` exporting `stateImpl(input, options)` that reads the persisted state from the checkpointer via `checkpointer.getTuple({ configurable: { thread_id } })`, returning `{ ok, messages, effectiveMessages, threadId }` (empty when no state exists) and verify the unit test for full history passes
- [ ] 1.2 Add `state` to `SESSION_ACTIONS` and to the `sessionSchema` action enum in `src/tools/session/index.js`, add an optional `threadId` field, and dispatch `state` to `stateImpl` in `sessionImpl`; verify the schema validation test passes
- [ ] 1.3 Wrap the `session` tool in `buildToolConfig()` (`src/tools/index.js`) to inject `checkpointer` from `runtimeOptions` and the `thread_id` from the runnable config, and add `checkpointer` to `CONSUMED_RUNTIME_OPTION_KEYS`; verify the runtimeOptions guard test passes

## 2. Tests

- [ ] 2.1 Add `tests/unit/tools/session/state.test.js` covering full history returned, effective window computed, missing thread returns empty, and the `state` action schema validation; verify `npm test` passes for the new test file

## 3. Verification

- [ ] 3.1 Run `npm run lint` and `npm run coverage` in the worktree and verify they pass
