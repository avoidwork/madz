# Proposal

## Why

The telemetry initialization block in `index.js` is duplicated verbatim: once in `doBootstrap()` (lines 202-212) and again in the `--index-code` branch of `main()` (lines 718-728). Eleven identical lines in two places means any change to telemetry initialization must be made twice, and the copies can silently drift.

## What Changes

- Extract the shared telemetry init block into a single module-level `async function initTelemetryGraceful()` in `index.js`.
- Replace the duplicated block in `doBootstrap()` with a call to the helper.
- Replace the duplicated block in the `--index-code` branch of `main()` with a call to the helper.
- No change to telemetry behavior, options, or failure handling. Pure DRY refactor.

## Capabilities

This is a pure refactor with no spec-level behavior change. The `telemetry` capability's requirements are unchanged. Per OpenSpec guidance, this change sets `skip_specs: true` in `.openspec.yaml` — no spec delta is introduced because no behavior changes.

### New Capabilities

None.

### Modified Capabilities

None.

## Non-goals

- No changes to `src/telemetry/provider.js`.
- No changes to telemetry configuration, options, or failure-handling semantics.
- No new dependencies.

## Impact

- `index.js` — the only file modified. Adds one module-level helper and replaces two duplicated blocks with calls to it.
- No API, dependency, or system behavior changes.
