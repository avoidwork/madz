# Tasks

## 1. Core Implementation

- [ ] 1.1 Add `state` to `SESSION_ACTIONS` and the `sessionSchema` enum in `src/tools/session/index.js`, add a `threadId` field to the schema, and dispatch to `stateImpl`. Verify the schema accepts `action: "state"` and `threadId`.
- [ ] 1.2 Create `src/tools/session/state.js` exporting `stateImpl(input, options)` that calls `agent.getState(config)` to read `state.values.messages` (full history) and `getEffectiveMessages(state.values)` (effective window), returning a structured object with `ok`, `messages`, and `effectiveMessages`. Verify the unit test passes.
- [ ] 1.3 Thread the agent instance (and/or checkpointer) into `buildToolConfig()` runtime options in `src/tools/index.js` so `stateImpl` can access it, and wire the `thread_id` from the current runnable config. Verify the tool is registered and the runtime options carry the agent.

## 2. Tests

- [ ] 2.1 Add `tests/unit/tools/session/state.test.js` covering: full history returned, effective window computed, missing thread returns empty, and `state` action validation in the schema. Verify the test passes.
- [ ] 2.2 Run `npm run test` scoped to the session tool tests and `npm run lint` to confirm no regressions.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
