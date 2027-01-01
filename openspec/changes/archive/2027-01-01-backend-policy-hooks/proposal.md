# Proposal

## Why

madz has declarative sandbox permissions (`sandbox.permissions`) — a static list of capability scopes like `filesystem:read` and `network:outbound`. That answers "may this agent use this capability at all." It cannot answer "may *this specific* operation happen." A quota (writes above 1 MB refused), content filtering (writes matching a forbidden pattern refused), or audit logging (operation allowed but recorded) all need a hook that receives the operation and returns allow or deny. None of those fit a static scope list.

## What Changes

- Add a policy hook registry (`src/agent/policyHooks.js`) with `registerPolicyHook`, `getPolicyHook`, `listPolicyHooks`, `enforcePolicy`, and `validatePolicyHooks`.
- Add a `sandbox.policyHooks` config section (Zod schema in `src/config/schemas/sandbox.js`) binding registered hooks to operations.
- Wire `enforcePolicy` into the backend operation dispatch path so every backend write/edit/delete is checked before execution.
- Add startup validation that throws on unknown hook names in config.

## Capabilities

### New Capabilities

- `policy-hooks`: Programmatic allow/deny validators that run on backend operations before they execute, configured via `sandbox.policyHooks` and registered via `registerPolicyHook`.

### Modified Capabilities

(none)

## Impact

- **Code:** `src/agent/policyHooks.js` (new), `src/config/schemas/sandbox.js` (modified), `src/agent/coreBackend.js` (modified).
- **Tests:** `tests/unit/agent/policyHooks.test.js` (new), `tests/integration/policyHooks.test.js` (new).
- **APIs:** New public exports from `src/agent/policyHooks.js`. Additive config field with empty-array default.
- **Dependencies:** None.

## Non-goals

- No built-in hooks (quota, content-filter, audit-log) — those are future work.
- No changes to the declarative permission system.
- No new dependencies.
- No UI for managing hooks.