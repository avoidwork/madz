# Tasks

## 1. Extract Telemetry Init Helper

- [ ] 1.1 Add a module-level `async function initTelemetryGraceful()` in `index.js` that guards on `config.telemetry?.enabled`, dynamically imports `./src/telemetry/provider.js`, calls `initTelemetry(config.telemetry)`, assigns `tracer = getTracer()` and `shutdownFn = shutdownTelemetry`, and on failure logs `logger.warn("[telemetry] Failed to initialize: ...")`. Verify the helper is defined at module scope and references the module-level `config`, `tracer`, `shutdownFn`, and `logger` bindings without shadowing them.

## 2. Replace Duplicated Blocks

- [ ] 2.1 Replace the duplicated telemetry block in `doBootstrap()` (currently ~lines 202-212) with a call to `initTelemetryGraceful()`. Verify the block no longer appears inline in `doBootstrap()`.
- [ ] 2.2 Replace the duplicated telemetry block in the `--index-code` branch of `main()` (currently ~lines 718-728) with a call to `initTelemetryGraceful()`. Verify the block no longer appears inline in `main()`.

## 3. Verify

- [ ] 3.1 Confirm the telemetry init block appears exactly once in `index.js` (the helper definition) via grep. Verify `npm run test` passes.
- [ ] 3.2 Verify `npm run lint` passes and `npm run start` does not crash.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
