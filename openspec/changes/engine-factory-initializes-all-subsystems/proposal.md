# Proposal

## Why

The `createEngine()` factory in `src/engine/index.js` does not initialize all subsystems the `engine-core` spec requires. The spec's "Engine factory" requirement states the factory SHALL initialize config, telemetry, scheduler, skills, memory, session state, checkpointer, and orchestrator — but telemetry, scheduler, GC, cron, Slack, and onboarding remain welded into `index.js`'s `initApp()`. The headless engine is therefore not self-contained, contradicting the spec.

## What Changes

- Move the process-level subsystem bootstrap (telemetry, cron `.env.cron` write + crontab sync, onboarding, GC manager, scheduler, Slack listener) into `createEngine()`.
- Expose the initialized subsystems on the returned capability object so the TUI in `index.js` can still consume them (`scheduleManager`, `onboarding`, `gcManager`, `gcTrigger`).
- Update `index.js` `initApp()` to delegate subsystem bootstrap to the engine and consume them from the engine object instead of initializing them itself.
- Update the engine's `shutdown()` to tear down the subsystems it now owns (GC manager, Slack listener, telemetry) idempotently, and update `index.js` `runShutdown()` accordingly.
- Reconcile the `engine-core` spec's "Engine factory" and "Shutdown" requirements to accurately describe the engine owning these subsystems.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `engine-core`: The "Engine factory" and "Shutdown" requirements are updated to reflect the engine owning telemetry, scheduler, GC, cron, Slack, and onboarding.

## Impact

- `src/engine/index.js` — `createEngine()` and `shutdown()`.
- `index.js` — `initApp()` and `runShutdown()`.
- `openspec/specs/engine-core/spec.md` — spec reconciliation.
- Tests in `tests/unit/engine/` and `tests/unit/` covering engine bootstrap and shutdown.

## Non-goals

- The engine WebSocket transport (`src/engine/transport.js`) remains a process-level concern in `index.js` and is out of scope.
- No change to the turn lifecycle, provider switching, or session introspection behavior.
