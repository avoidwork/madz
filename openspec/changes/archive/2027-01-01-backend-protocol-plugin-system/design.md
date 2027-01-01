# Design

## Context

madz has several backend types: the provider factory (`src/provider/`), the memory backend (`src/memory/`), the sandbox (`src/sandbox/`), and the agent backends (`src/agent/coreBackend.js`, `contextBackend.js`, `storeBackend.js`). Each is wired in core code with no abstraction for third-party extension.

The deepagents library exports `BackendProtocol` and `BackendFactory` types, but madz's own backends (provider, memory, sandbox) are not covered by those.

## Goals / Non-Goals

**Goals:**
- A Zod-declared protocol schema for backend factories
- A registry with validation, duplicate rejection, and name sanitization
- Fail-loud semantics for unknown backends and throwing factories

**Non-Goals:**
- Replacing existing backend implementations
- Config-driven plugin loading
- Changing the deepagents backend protocol

## Decisions

1. **New module `src/agent/backendRegistry.js`.** Exports `BackendProtocolSchema` (Zod), `BackendRegistryError`, `registerBackend(name, factory)`, `getBackend(name)`, `hasBackend(name)`, and `resolveBackend(name, config)`. Rationale: single module, no DI container.

2. **Protocol schema is minimal.** `{ name: z.string(), type: z.string(), create: z.function() }`. Rationale: the issue says "the interface must be established"; specific backend types can extend it later.

3. **Name validation: `/^[a-zA-Z0-9_-]+$/`.** Rationale: prevents path traversal and module identifier injection.

4. **Duplicate registration throws (last-wins rejected).** Rationale: deterministic; a silent overwrite hides bugs.

5. **Registry is a module-level singleton.** Rationale: backends are registered at import time by trusted code; a singleton matches the existing pattern (e.g., tool registry).

## Risks / Trade-offs

- **Protocol too minimal** → Specific backends may need more fields. Mitigation: the schema is extensible; adding fields is non-breaking.
- **Singleton registry** → Testing requires isolation. Mitigation: export a `createRegistry()` factory for tests alongside the singleton.