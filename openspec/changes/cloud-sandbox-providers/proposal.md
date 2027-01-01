# Proposal

## Why

madz executes tools in the local container only. For untrusted code, resource-heavy work, or ephemeral runs that must not persist, a remote sandbox provider is needed. The provider interface is the foundational work; individual cloud SDK integrations are additive.

## What Changes

- Add `sandbox.providers` config section with `default` provider name and per-provider credential fields
- Define a `SandboxProvider` interface (exec, read, write, destroy)
- Implement the `local` provider (delegates to the existing restrictedProcess)
- Add config validation: unknown provider name is a startup error; missing credentials are rejected
- Establish the registry pattern so adding E2B/Daytona/Modal later is additive

## Capabilities

### New Capabilities
- `sandbox-providers`: Provider interface and registry for sandbox execution backends

### Modified Capabilities

(none)

## Impact

- `src/config/schemas/sandbox.js` — new `providers` section
- `src/sandbox/providers/` — new directory with interface and local provider
- `tests/unit/sandbox/providers.test.js` — new test file
- No new SDK dependencies in this change (interface + local only)

## Non-goals

- Implementing E2B, Daytona, or Modal SDK integrations (additive, future)
- Changing the existing tool layer (providers are consumed by a future integration point)
- Credential rotation or vault integration