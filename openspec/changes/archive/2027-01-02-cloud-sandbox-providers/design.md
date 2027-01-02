# Design

## Context

madz's sandbox layer (`src/sandbox/`) currently provides path resolution, URL filtering, and notification channels. Tool execution goes through `restrictedProcess` (a Landlock-bounded shell). There is no provider abstraction — execution is always local.

The `SandboxScopeSchema` in `src/config/schemas/sandbox.js` defines paths, permissions, and size limits. A new `providers` section will sit alongside these.

## Goals / Non-Goals

**Goals:**
- Define the `SandboxProvider` interface (exec, read, write, destroy)
- Implement a provider registry with validation
- Implement the `local` provider (delegates to existing restrictedProcess)
- Config schema for `sandbox.providers`
- Fail-loud semantics (no silent fallback)

**Non-Goals:**
- E2B/Daytona/Modal SDK integrations (future, additive)
- Changing the tool layer's execution path (future integration point)
- Credential vault integration

## Decisions

1. **New directory `src/sandbox/providers/`** with `index.js` (registry + interface validation) and `local.js` (local provider). Rationale: keeps the provider code separate from the existing path/URL utilities.

2. **Registry is a simple Map with validation.** `registerProvider(name, provider)` validates the interface (all four methods present), rejects duplicates, and stores the instance. `getProvider(name)` returns the instance or null. Rationale: KISS — no DI container needed for four methods.

3. **Config schema adds `providers` to `SandboxScopeSchema`.** Shape: `{ default: z.string().default("local"), [providerName]: z.object({...credentials}).optional() }`. Since provider-specific fields are open-ended, use `z.record(z.unknown())` for non-default keys, or a fixed set of known providers. Rationale: fixed set is more type-safe and matches the issue's explicit list.

4. **Local provider delegates to `restrictedProcess`.** The `exec` method calls the existing process tool's underlying execution. `read`/`write` delegate to the filesystem tools. `destroy` is a no-op (local has nothing to tear down). Rationale: the local provider is the baseline; it must not change existing behavior.

5. **No silent fallback.** If `sandbox.providers.default` names a provider not in the registry, startup throws. Rationale: the issue explicitly requires this.

## Risks / Trade-offs

- **Interface rigidity** → The four-method interface may need expansion (e.g., `upload`, `download`). Mitigation: the registry validates at construction, so adding methods later is a breaking change only for new providers.
- **Local provider is a thin wrapper** → It adds indirection without isolation. Mitigation: it establishes the pattern; the value is in the cloud providers.