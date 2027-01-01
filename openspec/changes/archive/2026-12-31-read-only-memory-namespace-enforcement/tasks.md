# Tasks

## 1. Config Schema Extension

- [x] 1.1 Add `readOnlyNamespaces` field to `AgentMemorySchema` in `src/config/schemas/agent.js` as `z.record(z.string(), z.object({ readOnly: z.boolean() })).default({})`. Verify by running `node -e "const {AgentMemorySchema}=require('./src/config/schemas/agent.js'); console.log(JSON.stringify(AgentMemorySchema.parse({})))"` and confirming `readOnlyNamespaces` defaults to `{}`.

## 2. PersistentStore Enforcement

- [x] 2.1 Modify `PersistentStore` constructor in `src/agent/storeBackend.js` to accept an optional `readOnlyNamespaces` parameter and store it as a private field. Update `createPersistentStore()` to pass `config.agent.memory.readOnlyNamespaces`. Verify by running existing storeBackend tests.
- [x] 2.2 Add namespace read-only check logic to `PersistentStore.batch()`: before delegating to `super.batch()`, check if any mutation operation's namespace first-segment matches a read-only key. If so, throw/reject with a descriptive error. Verify with a new unit test that writes to a read-only namespace are rejected.
- [x] 2.3 Ensure read operations (search, get, listNamespaces) pass through unmodified on read-only namespaces. Verify with a unit test that reads from a read-only namespace succeed.

## 3. Unit Tests

- [x] 3.1 Add test cases to `tests/unit/storeBackend.test.js` covering: write rejection on read-only namespace, read access on read-only namespace, backward compatibility (empty config allows all writes), namespace prefix matching (sub-namespace inherits read-only), non-matching namespace is writable. Verify all tests pass with `npm test`.

## 4. Integration Verification

- [x] 4.1 Run the full test suite (`npm test`) and lint (`npm run lint`) to confirm no regressions. Verify application starts without errors.