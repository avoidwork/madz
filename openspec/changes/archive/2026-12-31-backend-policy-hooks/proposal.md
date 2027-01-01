# Proposal

## Why

Declarative permissions (first-match-wins glob rules) cover most access-control
needs, but some scenarios require programmatic validation: checking file content
before allowing writes, enforcing quota limits, auditing operations, or
integrating with external policy engines. Without backend policy hooks, madz is
limited to static path-pattern rules (issue #2868).

## What Changes

- Add a `sandbox.policyHooks` config section accepting hook definitions
  (`{ name, hook, operations?, options? }`), validated by the sandbox zod schema.
- Add a name-keyed policy hook registry (`src/agent/policyHooks.js`) with
  `registerPolicyHook`, `getPolicyHook`, and `listPolicyHooks`.
- Add a hook runner (`createPolicyHookRunner`) that evaluates an ordered hook
  chain per operation with fail-closed semantics: a hook that throws or returns
  a malformed shape denies the operation.
- Add a backend wrapper (`withPolicyHooks`) that intercepts `read`, `readRaw`,
  `write`, `edit`, and `delete` on any BackendProtocolV2-shaped backend before
  delegation, returning structured denial errors instead of throwing.
- Wire the wrapper around the `CompositeBackend` in `src/agent/deepAgents.js`
  so hooks intercept at the routing layer before operations reach the core,
  context, and store backends.
- Add three built-in hooks: `quota` (byte-budget enforcement), `contentFilter`
  (deny patterns on write content), and `auditLog` (metadata-only operation
  logging; never logs content).
- Hook names in config are validated against the registry — config is data, not
  code; no hook injection via config.

## Capabilities

### New Capabilities

- `backend-policy-hooks`: Programmatic allow/deny validation of filesystem
  backend operations — hook contract, registry, fail-closed runner, backend
  wrapper wiring, and built-in hooks (quota, contentFilter, auditLog).

### Modified Capabilities

<!-- None: declarative permissions are unchanged; hooks are additive. -->

## Impact

- **Code:** new `src/agent/policyHooks.js`; modified `src/config/schemas/sandbox.js`,
  `config.yaml`, `src/agent/deepAgents.js` (backend construction).
- **APIs:** new public exports from `src/agent/policyHooks.js`; new optional
  `sandbox.policyHooks` config key (default empty — feature off).
- **Dependencies:** none — hooks are local functions evaluated in-process.
- **Tests:** new `tests/unit/agent/policyHooks.test.js` (unit + integration).

## Non-goals

- No changes to deepagents library internals or declarative glob permissions.
- No external policy servers (e.g., OPA) — rejected in the issue as adding
  network dependency and latency.
- No arbitrary user-supplied hook functions from config (security boundary).
- No net-deduction accounting for quota overwrites (bytes of each allowed write
  are counted; documented semantics).