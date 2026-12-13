# Proposal

## Why

The telemetry initialization block in `index.js` is duplicated verbatim in two places: inside `doBootstrap()` and inside the `--index-code` branch of `main()`. Both blocks dynamically import `./src/telemetry/provider.js`, call `initTelemetry(config.telemetry)`, capture the tracer and shutdown function, and warn on failure. This duplication is a maintenance hazard — any change to telemetry setup must be applied in two places.

## What Changes

- Extract the shared telemetry initialization block into a single module-level helper, `async function initTelemetryGraceful()`, in `index.js`.
- Replace the inline block in `doBootstrap()` with a call to the helper.
- Replace the inline block in the `--index-code` branch of `main()` with a call to the helper.
- Preserve the existing graceful-degradation semantics: the helper never throws, and on failure it logs a warning via the existing `logger`.
- Preserve the `if (config.telemetry?.enabled)` guard so behavior is unchanged when telemetry is disabled.
- Pure refactor — no behavior change, no new dependencies, no telemetry config (endpoints/keys) logged or persisted.

## Capabilities

### New Capabilities

None. This is a pure refactor with no spec-level behavior change.

### Modified Capabilities

None. No existing capability's requirements change.

## Non-goals

- No change to telemetry provider behavior or configuration.
- No new dependencies.
- No logging or persisting of telemetry endpoints/keys.
- No changes to any file other than `index.js`.

## Impact

- `index.js` — the only file modified. The helper is defined at module scope so both call sites can reach it, reusing the existing module-level `config`, `tracer`, `shutdownFn`, and `logger` bindings. No new imports are added.
