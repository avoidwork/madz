# Tasks

## 1. Engine factory unit test

- [x] 1.1 Create `tests/unit/engine/index.test.js` that boots the engine headless via `createEngine()` (mocking the orchestrator via the `createOrchestrator` option, using a temp dir via `mkdtemp`, and passing `reset: true`) and asserts the factory resolves without error when invoked without a frontend. Verify: `timeout 90 node --test tests/unit/engine/index.test.js` passes.
- [x] 1.2 Assert the full capability surface exists as functions: dispatch, resume, abort, switchProvider, compactContext, getContextMessages, resetThreadState, listSessions, saveCurrentSession, shutdown. Verify: the test asserts `typeof engine[method] === "function"` for each.
- [x] 1.3 Assert the introspection bindings exist: config, registry, sessionState, checkpointer, model, systemPrompt, contextLength, getProviderName, getProviderConfig. Verify: the test asserts each binding is present and `getProviderName`/`getProviderConfig` are functions.
- [x] 1.4 Run `npm run lint` and `timeout 90 node --test tests/unit/engine/index.test.js` and confirm both pass. Verify: lint clean and the engine factory test passes.

## Workflow follow-up

- Archive the OpenSpec change after implementation and audit pass.
- Update the PR title and description via update-pr.
- Post the audit results as a PR comment.
