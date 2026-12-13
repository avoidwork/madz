# Tasks

## 1. Extract telemetry init helper

- [x] 1.1 Add a module-level `async function initTelemetryGraceful()` to `index.js` containing the shared telemetry init block (dynamic import of `./src/telemetry/provider.js`, `initTelemetry(config.telemetry)`, `tracer = getTracer()`, `shutdownFn = shutdownTelemetry`, warn on failure). Verify the helper is defined at module scope and does not throw on failure.
- [x] 1.2 Replace the inline telemetry block in `doBootstrap()` with a call to `initTelemetryGraceful()` inside the existing `if (config.telemetry?.enabled)` guard. Verify the block appears exactly once and `doBootstrap()` invokes the helper.
- [x] 1.3 Replace the inline telemetry block in the `--index-code` branch of `main()` with a call to `initTelemetryGraceful()` inside the existing `if (config.telemetry?.enabled)` guard. Verify the `--index-code` path invokes the helper before `runIndexCode()`.

## 2. Verify

- [x] 2.1 Run `npm run lint` and `npm run test` in the worktree and verify both pass.
