# Design

## Context

madz's sandbox permissions (`sandbox.permissions`) are a static list of capability scopes. They answer "may this agent use this capability at all" but cannot express per-operation policies like quotas, content filtering, or audit logging. The backend operation dispatch path (`src/agent/coreBackend.js` → `LocalShellBackend`) has no interception point for programmatic checks.

## Goals / Non-Goals

**Goals:**
- Provide a registry of named policy hooks that operators register programmatically.
- Bind hooks to operations via `sandbox.policyHooks` config.
- Enforce hooks before backend operations execute, with fail-closed semantics.
- Validate hook names at startup — unknown hooks are a hard error.

**Non-Goals:**
- No built-in hooks (quota, content-filter, audit-log) — future work.
- No changes to the declarative permission system.
- No new dependencies.

## Decisions

1. **Module-level Map registry, not config-driven.** Hooks are registered programmatically via `registerPolicyHook(name, fn)`. Config only binds them to operations. This separates "what hooks exist" from "where they apply" and allows plugins to register hooks without config changes.

2. **`enforcePolicy` is the single enforcement entry point.** It reads config, filters bindings by operation action, invokes matching hooks with `Promise.race` for timeout, and returns the first deny or `{ allowed: true }`. AND semantics: all matching hooks must allow.

3. **Fail-closed on throw or timeout.** A hook that throws or exceeds the timeout is treated as deny. The error is logged (without full options). This prevents a misbehaving hook from silently allowing operations.

4. **Timeout via `Promise.race`.** Each hook invocation is raced against a timer. Default 5000ms, overridable per-binding via `options.timeoutMs`. The timer is cleared on resolution to prevent leaks.

5. **Backend wrapping, not middleware.** The policy check wraps the backend's write/edit/delete methods via a proxy in `createCoreBackend()`. This keeps the change localized and additive — no middleware stack changes, no deepagents API changes.

6. **Operation descriptor shape: `{ action, path?, url?, payload? }`.** A flat, serializable object. `action` is the operation type (e.g., "write", "edit", "delete"). `path`/`url` identify the target. `payload` carries metadata (e.g., `{ size: 2048 }`).

7. **Sensitive options redacted in logs.** Only the hook name and operation action are logged. The `options` object is never serialized to logs.

## Risks / Trade-offs

- [Backend wrapping may miss some operation paths] → The proxy wraps all mutating methods (write, edit, delete, append). Read-only operations are not policy-checked (they don't modify state). If new mutating methods are added to LocalShellBackend, the proxy must be extended.
- [Timeout timer leak] → `Promise.race` with a cleared timer on resolution. The `finally` block clears the timer regardless of outcome.
- [Registry is process-global] → Acceptable for a single-process CLI. If madz ever runs multiple agents in one process, the registry would need scoping. Documented as a known limitation.

## Migration Plan

Purely additive. No migration. Rollback is a revert — the empty-array default means no hooks are enforced without explicit config.