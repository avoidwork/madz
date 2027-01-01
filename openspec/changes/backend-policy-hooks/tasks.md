# Tasks

## 1. Policy hook module (registry, runner, wrapper, built-ins)

- [ ] 1.1 Create `src/agent/policyHooks.js` with the hook registry (`registerPolicyHook`, `getPolicyHook`, `listPolicyHooks`) and the three built-ins (`quota`, `contentFilter`, `auditLog`) registered at module load. Verify: module imports cleanly; `listPolicyHooks()` returns the three built-in names (covered by unit tests).
- [ ] 1.2 Implement `createPolicyHookRunner(definitions)` — ordered evaluation, first-denial short-circuit, fail-closed on throw or malformed return, Pino logging of hook failures. Verify: unit tests cover allow, deny, ordering, throw, invalid shape, multiple hooks (tests/unit/agent/policyHooks.test.js).
- [ ] 1.3 Implement `withPolicyHooks(backend, runner)` — Proxy wrapper intercepting `read`, `readRaw`, `write`, `edit`, `delete`; denied operations return a structured denial result without invoking the backend; unknown methods forwarded. Verify: unit tests with a stub backend assert the backend is never invoked on denial and is invoked on allow.

## 2. Config schema

- [ ] 2.1 Add `policyHooks` to `SandboxScopeSchema` in `src/config/schemas/sandbox.js`: array of `{ name, hook, operations?, options? }`, default `[]`, `hook` validated against registered hook names. Verify: config schema unit test — valid definitions parse, unknown hook name fails validation, default is empty array.

## 3. Backend wiring

- [ ] 3.1 Wire the runner and wrapper into backend construction in `src/agent/deepAgents.js` (~line 780): when `config.sandbox.policyHooks` is non-empty, wrap the `CompositeBackend` with `withPolicyHooks`; otherwise pass through unchanged. Verify: integration test configures a quota hook, writes until the budget is exceeded, and asserts the next write is denied while reads succeed.

## 4. Integration verification

- [ ] 4.1 Run the new unit + integration tests and the existing sandbox/agent test files to confirm no regressions; run lint. Verify: `node --test tests/unit/agent/policyHooks.test.js` passes and existing tests in `tests/unit/` for sandbox/coreBackend/storeBackend still pass.

## Workflow follow-up

- Archive this change after implementation and PR update.