# Tasks

## 1. Context schema definition and orchestrator wiring

- [ ] 1.1 Define and export `contextSchema` (Zod object, all-optional fields: `userId`, `sessionId`, `featureFlags` as `z.record(z.string(), z.boolean())`, `model`, `cwd`) in `src/agent/deepAgents.js`, and pass it to the `createDeepAgent` call in `createDeepAgentsOrchestrator`. Verify: `node -e "import('./src/agent/deepAgents.js').then(m => console.log(typeof m.contextSchema))"` prints `object`, and the schema parses `{}`, rejects `{ userId: 1 }`, and strips unknown fields.
- [ ] 1.2 Add unit tests in `tests/unit/agent/contextSchema.test.js` covering: schema passed to `createDeepAgent` (mock the factory), full/empty context validation, wrong-type rejection, unknown-field stripping, and propagation of validated context to a tool's runtime. Verify: `node --test tests/unit/agent/contextSchema.test.js` passes.

## 2. Invocation-time context passing

- [ ] 2.1 In `runAgent` (`index.js`), pass `context` in the `agent.stream(input, {...})` options built from available session metadata (`sessionId` from `sessionState.getSessionId()`, `model` from `providerConfig?.model`, `cwd` from `process.cwd()`), omitting fields with no value. Verify: a unit test asserts the stream options include a schema-valid context, and `node --check index.js` passes.

## 3. Integration verification

- [ ] 3.1 Run the scoped tests, `npm run lint`, and `npm run coverage`; confirm the application starts without crashing (`timeout 10 npm start`). Verify: all three commands exit 0 and the app-start check shows no crash.

## Workflow follow-up

- Archive this change via the OpenSpec archive workflow (sync delta specs into main specs).