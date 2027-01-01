# Design

## Context

See proposal.md — Why. madz builds its agent storage in `src/agent/deepAgents.js`: a `CompositeBackend` with a default `LocalShellBackend` (`createCoreBackend()`), a context route from `createContextBackend()` (`src/agent/contextBackend.js`), and an optional `/memories/` `StoreBackend` route, optionally wrapped by `withPolicyHooks()` (`src/agent/policyHooks.js`). deepagents already exports `BackendProtocolV2` (type), `CompositeBackend`, and `FilesystemBackend` — verified in `node_modules/deepagents/dist/index.d.ts`. Config flows through `src/config/config.js` (`ConfigSchema`) and `src/config/loader.js`; the loader's env-var reverse map derives automatically from `ConfigSchema`, so a new section needs no loader special-casing.

## Goals / Non-Goals

**Goals:**

- A single new module (`src/agent/backendRegistry.js`) owning path validation, protocol validation, and load orchestration.
- Zero behavior change when `backends` is empty (the default).
- Structured logging for every skip/failure; no silent catches.

**Non-Goals:**

- No hot reload, no scaffolding CLI, no `SandboxBackendProtocolV2` (execute-capable) support.
- No changes to policy-hook semantics — custom routes inherit the existing wrapper.

## Decisions

1. **Config shape: `z.record(BackendEntrySchema)` keyed by name.**
   Each entry: `{ module: string, route: string, enabled: boolean = true }`. Route validation in zod: starts with `/`, not exactly `/`; normalization to a trailing slash happens in the registry (zod `.transform` would complicate the loader's reverse map). Alternative considered: array of entries — rejected because a record gives named lookups and matches the `vector.projects` / `mcp.servers` precedent.

2. **Path allowlisting: resolve against project root; reject escapes.**
   `validateBackendPath(modulePath, allowedDirs)` resolves the path (relative → against each allowed dir, absolute → checked against each allowed dir prefix), requires the result to be an existing file, and throws a `BackendRegistryError` (domain error class extending `Error`, per AGENTS.md §3.3) otherwise. Allowed dirs default to `[config.cwd]`. Alternative: reuse `src/sandbox/pathResolver.js` — rejected because it is tool-layer scoped (sandbox.paths semantics with `!` negations) and would couple the registry to tool config; a small dedicated resolver is simpler (KISS).

3. **Module loading: dynamic `import()` of the resolved absolute `file://` path.**
   No `eval`/`new Function` (forbidden). Accept either a named `createBackend` export (factory, called with the entry config) or a default-exported backend instance. Importing via `pathToFileURL(resolved).href` avoids Windows/path-specifier ambiguity.

4. **Protocol validation: structural checks + smoke round trip.**
   `validateBackendProtocol(backend, name)` checks the seven required methods are functions (`delete` optional), then performs a `write` → `read` → `delete`-or-leave round trip on a probe path (`/__madz_probe__/<uuid>`), catching throws into a violations list. Return type check: results must be objects (structured results per BackendProtocolV2). All violations are collected and returned together so operators see every problem in one log line. Alternative: validate return types on every call — rejected as hot-path overhead; startup validation is the contract point.

5. **Skip-on-error at startup.**
   `loadCustomBackends(config)` iterates entries, wraps each load in try/catch, logs `{ backend, route, error }` via `src/shared/logger.js`, and continues. Mirrors `PersistentStore`'s corrupt-file behavior. Fail-fast was rejected: one bad plugin must not brick the harness.

6. **Concurrency: module-level in-flight promise guard.**
   `loadCustomBackends` memoizes its in-flight promise per config identity so concurrent callers (e.g. orchestrator + subagent factory) share one load; completed loads are cached. This satisfies the concurrent-access edge case without a lock library.

7. **Routing wiring in `deepAgents.js`.**
   Spread registry output into the CompositeBackend routes object *after* built-in routes are constructed but build the merged object so built-in keys win: `{ ...customRoutes, [contextRoute]: contextBackend, ...memoriesRoute }` — a custom route colliding with a built-in is dropped by key precedence, and the registry itself logs collisions against a reserved-route list (`/memories/`, the context route).

8. **Docs and template.**
   `docs/BACKENDS.md` documents the interface as exported by the pinned deepagents version (version noted in the doc header to flag drift). `templates/backend/myBackend.js` is a plain ESM in-memory implementation (Map-backed) with JSDoc; `templates/backend/README.md` carries the config snippet. The template is not referenced by default config, so it is never auto-loaded.

## Risks / Trade-offs

- [Trust model] Anyone who can edit `config.yaml` can execute code via a backend module → documented explicitly; the allowlist prevents crafted-path/accidental execution, not a malicious operator (who already has code execution via skills/hooks). Stated in docs/BACKENDS.md and the PR threat-model section.
- [Doc drift from deepagents upgrades] → the doc header pins the documented deepagents version; protocol validation checks the live interface at runtime, so drift surfaces as validation errors, not silent breakage.
- [Probe round trip mutates the custom backend] → probe path is namespaced under `/__madz_probe__/` and documented; backends that reject unknown paths still pass because only the structured-result shape is checked, and a thrown error is reported as a violation with the backend name.
- [Record-keyed config and env sync] → generic reverse-map handling covers `BACKENDS_<NAME>_MODULE`-style vars; no special-casing added (YAGNI).

## Migration Plan

Additive only. No config migration required; `backends` defaults to `{}`. Rollback = revert the PR; no state is persisted by the registry.

## Open Questions

(none)