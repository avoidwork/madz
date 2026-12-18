# Tasks

## 1. Session-scoped storage path

- [x] 1.1 In `src/tools/todo/index.js`, derive the todo file path from the current session ID (e.g. `todo-<sessionId>.json` in `config.memory.toolsDir`), validating the session ID with `assertSessionId` from `src/session/sessionId.js`, and fall back to the shared `todo.json` when no session context is available. Verify the session-scoped path is derived and the fallback path is used without session context.
- [x] 1.2 Preserve the existing read-modify-write mutex and atomic temp-file+rename write so concurrent calls within a session remain serialized. Verify the mutex still serializes concurrent calls within a session.

## 2. Thread session context into the tool

- [x] 2.1 Re-wrap the `todo` tool in `buildToolConfig` (`src/tools/index.js`) like the `skill` tool, passing the current session ID via runtime options. Verify the tool receives session context at runtime.
- [x] 2.2 Add the new runtime option key to `CONSUMED_RUNTIME_OPTION_KEYS` (`src/tools/index.js:458`). Verify the guard test passes.

## 3. Unit tests

- [x] 3.1 Add `tests/unit/tools/todo.test.js` cases asserting isolation between two session IDs (create under A, list under B returns empty), the fallback path, and that the mutex still serializes concurrent calls within a session. Verify the new tests pass.
- [x] 3.2 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all pass with no regressions.

## Workflow follow-up

- [ ] Archive the change after the project's review requirements are satisfied.
- [ ] Verify the archived result.
