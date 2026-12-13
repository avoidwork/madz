# Proposal

## Why

The telemetry initialization block in `index.js` is duplicated verbatim in two places: inside `doBootstrap()` (lines 202-212) and inside the `--index-code` branch of `main()` (lines 718-728). Eleven identical lines in two locations means any change to telemetry initialization must be made twice, and the copies can silently drift.

## What Changes

- Extract a module-level `async function initTelemetryGraceful()` in `index.js` containing the shared telemetry initialization block exactly once.
- Replace the inline block in `doBootstrap()` with a call to `await initTelemetryGraceful();`.
- Replace the inline block in the `--index-code` branch of `main()` with a call to `await initTelemetryGraceful();`.
- Add a test asserting the helper is invoked on both the bootstrap path and the `--index-code` path, if not already covered.
- No behavior change. Pure refactor of existing code.

## Capabilities

### New Capabilities

None. This is a pure refactor with no spec-level behavior change. The existing `telemetry` capability already covers "Early Telemetry Initialization" (the system SHALL initialize telemetry before subsystems that can fail during bootstrap, and the `--index-code` path MUST be traced). This change does not alter that behavior. `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Impact

- `index.js` — the only file modified. The module-level `config`, `tracer`, `shutdownFn`, and `logger` state are reused by the new helper; no new parameters are introduced.
- `src/telemetry/provider.js` — unchanged.
- Tests — a new test in the index.js test suite asserting the helper is invoked on both paths; existing tests pass unchanged.

## Non-goals

- No change to `src/telemetry/provider.js` or any other module.
- No change to telemetry behavior, options, or failure handling.
- No change to the `telemetry` spec requirements.
