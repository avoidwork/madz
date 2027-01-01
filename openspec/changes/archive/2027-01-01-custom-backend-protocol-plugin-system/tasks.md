# Tasks

## 1. Backends config schema

- [x] 1.1 Create `src/config/schemas/backends.js` exporting `BackendsSchema` (z.record of `{ module, route, enabled }` with route validation: starts with `/`, not `/`); wire into `src/config/config.js` ConfigSchema with `{}` default and re-export from `src/config/schemas/index.js` and `config.js`. Verify: `tests/unit/config/schemas/backends.test.js` passes (defaults, valid entry, invalid route rejected).

## 2. Backend registry

- [x] 2.1 Create `src/agent/backendRegistry.js` with `BackendRegistryError`, `validateBackendPath(modulePath, allowedDirs)` (resolve against allowlist, reject traversal/missing/non-file, return resolved absolute path), and `validateBackendProtocol(backend, name)` (required-method checks + write/read smoke round trip, structured violations list). Verify: `tests/unit/agent/backendRegistry.test.js` covers valid/missing-method/non-function/throwing backends and path allowlisting incl. traversal rejection.
- [x] 2.2 Add `loadCustomBackends(config)` to the registry: iterate `config.backends`, skip disabled, validate path, dynamic `import()` via `pathToFileURL`, accept `createBackend` factory or default instance export, validate protocol, log-and-skip failures via `src/shared/logger.js`, memoize in-flight promise for concurrent callers, return `{ [normalizedRoute]: backend }`. Verify: registry unit tests cover loading fixtures, skip-on-error, disabled entries, and concurrent load sharing one load.

## 3. CompositeBackend routing integration

- [x] 3.1 Wire `loadCustomBackends(config)` into `src/agent/deepAgents.js`: merge custom routes under built-in route precedence (built-ins win), log collisions. Verify: `tests/integration/customBackendRouting.test.js` registers an in-memory custom backend fixture and verifies file operations route through CompositeBackend; default config routing unchanged.

## 4. Documentation and template

- [x] 4.1 Write `docs/BACKENDS.md` (BackendProtocolV2 methods/signatures/result types, lifecycle, security model incl. own-credentials rule and path allowlisting) and link it from `docs/README.md`. Verify: file exists, links resolve, all seven required methods documented.
- [x] 4.2 Create `templates/backend/myBackend.js` (commented in-memory BackendProtocolV2 implementation) and `templates/backend/README.md` (config.yaml registration snippet, security expectations). Verify: registry unit test loads the template module and `validateBackendProtocol` passes.

## 5. Integration verification

- [x] 5.1 Run the new unit and integration tests plus `npm run lint`; confirm the app starts (`npm start` smoke with timeout) and no forbidden patterns were introduced. Verify: all commands exit 0.