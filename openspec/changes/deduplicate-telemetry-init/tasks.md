# Tasks

## 1. Extract shared telemetry helper

- [ ] 1.1 Add a module-level `async function initTelemetryGraceful()` in index.js containing the shared telemetry initialization block (guard on `config.telemetry?.enabled`, dynamic import of `./src/telemetry/provider.js`, destructure `{ initTelemetry, getTracer, shutdownTelemetry }`, `await initTelemetry(config.telemetry)`, assign `tracer = getTracer()` and `shutdownFn = shutdownTelemetry`, `catch` logging `logger.warn(\`[telemetry] Failed to initialize: ${err.message}\`)`) and verify the helper is defined exactly once in the module.

## 2. Wire helper into both call sites

- [ ] 2.1 Replace the inline telemetry block in `doBootstrap()` (lines 202-212) with `await initTelemetryGraceful();` and verify the duplicated block is removed and the surrounding comment/ordering is preserved.
- [ ] 2.2 Replace the inline telemetry block in the `--index-code` branch of `main()` (lines 718-728) with `await initTelemetryGraceful();` and verify the duplicated block is removed and the surrounding logic is preserved.

## 3. Tests

- [ ] 3.1 Add a test asserting `initTelemetryGraceful()` is invoked on the bootstrap path and verify the test passes.
- [ ] 3.2 Add a test asserting `initTelemetryGraceful()` is invoked on the `--index-code` path and verify the test passes.
- [ ] 3.3 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all existing index.js tests pass unchanged.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
