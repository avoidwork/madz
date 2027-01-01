# Proposal

## Why

madz composes agent storage through deepagents' `CompositeBackend`, but the routing table is hard-wired to built-in backends (core filesystem, context, memories). Operators who need custom storage (remote object stores, encrypted volumes, tenant-scoped filesystems) must fork madz. A public, documented backend protocol plus a config-driven plugin registry lets them plug in their own `BackendProtocolV2` implementations without touching madz source.

## What Changes

- Add `docs/BACKENDS.md`: public reference for the `BackendProtocolV2` interface (methods, signatures, result types, lifecycle) and the custom-backend security model; link it from `docs/README.md`.
- Add a `backends` config section: new zod schema `src/config/schemas/backends.js` (record of named entries with `module`, `route`, `enabled`), wired into `ConfigSchema` (`src/config/config.js`) and re-exported from `src/config/schemas/index.js`.
- Add `src/agent/backendRegistry.js`: startup registry that validates backend module paths against allowed directories, dynamically imports them, validates conformance to `BackendProtocolV2` (method existence, structured-result smoke round trip), and returns a routes map. Invalid backends are logged and skipped — startup never crashes on one bad backend.
- Wire registry output into the `CompositeBackend` routing table in `src/agent/deepAgents.js`; custom routes never shadow built-in routes.
- Add `templates/backend/`: a fully commented in-memory `BackendProtocolV2` implementation plus a README with the registration snippet.
- No new dependencies: `BackendProtocolV2` and `CompositeBackend` are already exported by `deepagents`.

## Capabilities

### New Capabilities

- `custom-backend-registry`: Config-driven registration, path allowlisting, protocol validation, and CompositeBackend routing of user-supplied `BackendProtocolV2` backends, including the public protocol documentation and implementation template.

### Modified Capabilities

(none — no existing capability's requirements change; `config-system` gains a new section but its stated requirements are unaffected, and the new section's requirements live in `custom-backend-registry`.)

## Impact

- **Code:** `src/config/schemas/backends.js` (new), `src/config/schemas/index.js`, `src/config/config.js`, `src/agent/backendRegistry.js` (new), `src/agent/deepAgents.js` (routing wiring).
- **Docs:** `docs/BACKENDS.md` (new), `docs/README.md` (link).
- **Templates:** `templates/backend/myBackend.js`, `templates/backend/README.md` (new).
- **Tests:** `tests/unit/config/schemas/backends.test.js`, `tests/unit/agent/backendRegistry.test.js`, `tests/integration/customBackendRouting.test.js` (new).
- **Security:** custom backends manage their own credentials (madz never handles them); module paths restricted to allowed directories; dynamic `import()` only of resolved, existing, allowlisted files; custom routes inherit the existing policy-hook wrapper.
- **Dependencies:** none added.

## Non-goals

- Hot reload of backends at runtime.
- A plugin marketplace, scaffolding CLI, or backend lifecycle management UI.
- Documenting or validating `SandboxBackendProtocolV2` (execution-capable backends) — file-operations backends only.
- Changing policy-hook semantics or the default routing table when no custom backends are configured.