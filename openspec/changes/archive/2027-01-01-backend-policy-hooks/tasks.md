# Tasks

## 1. Policy Hook Registry

- [ ] 1.1 Create `src/agent/policyHooks.js` with `registerPolicyHook(name, fn)`, `getPolicyHook(name)`, `listPolicyHooks()`, and a module-level `Map` registry. Verify: unit tests in `tests/unit/agent/policyHooks.test.js` confirm registration, retrieval, listing, and overwrite semantics.

## 2. Config Schema Extension

- [ ] 2.1 Add `policyHooks` field to `SandboxScopeSchema` in `src/config/schemas/sandbox.js`: an array of `{ name, hook, operations (min 1), options? }` with empty-array default. Verify: existing config tests pass and the schema accepts valid bindings while rejecting empty operations.

## 3. Policy Enforcement

- [ ] 3.1 Add `enforcePolicy(operation)` to `src/agent/policyHooks.js`. It reads `config.sandbox.policyHooks`, filters bindings matching the operation's `action`, invokes each hook with `Promise.race` timeout (default 5000ms), and returns the first deny or `{ allowed: true }`. Fail-closed on throw/timeout. Verify: unit tests cover no-hooks passthrough, single allow, single deny, multi-hook AND, throw-as-deny, timeout-as-deny.

## 4. Startup Validation

- [ ] 4.1 Add `validatePolicyHooks()` to `src/agent/policyHooks.js`. It iterates `config.sandbox.policyHooks` and throws on unknown hook names. Verify: unit test confirms unknown hook throws and valid bindings pass.

## 5. Backend Integration

- [ ] 5.1 Wrap the backend returned by `createCoreBackend()` with a policy-aware proxy that calls `enforcePolicy` before delegating write/edit/delete/append operations. Verify: integration test in `tests/integration/policyHooks.test.js` registers a quota hook, performs a write above the limit, and verifies it is refused with the hook's reason.

## 6. Verification

- [ ] 6.1 Run scoped tests (`tests/unit/agent/policyHooks.test.js`, `tests/integration/policyHooks.test.js`), plus `npm run lint`. Verify: all pass with no regressions.

## Workflow follow-up

- Archive the OpenSpec change (sync delta specs into main specs — sync is mandatory).
- Update the PR title/description via update-pr.
- Post the audit comment on the PR.