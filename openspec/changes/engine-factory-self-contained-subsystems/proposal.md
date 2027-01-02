# Proposal

## Why

The `createEngine()` factory in `src/engine/index.js` does not initialize all subsystems the `engine-core` spec requires. Telemetry, scheduler, GC, cron, Slack, and onboarding remain welded into `index.js`'s `initApp()`, so the headless engine is not self-contained as the spec describes. This is a spec-vs-implementation mismatch from the headless engine PRs (#2987, #2989).

## What Changes

- Move process-level subsystem bootstrap (telemetry, `.env.cron` write, crontab sync, onboarding, GC manager, ScheduleManager, Slack Socket Mode listener) from `index.js` `initApp()` into `createEngine()` in `src/engine/index.js`.
- Expose the newly-owned subsystem handles (`scheduleManager`, `gcManager`, `gcTrigger`, `onboarding`, `slackListener`) on the engine capability object so the TUI/CLI can consume them.
- Extend `createEngine()`'s `shutdown()` to idempotently tear down all subsystems it now owns (GC manager, Slack listener, telemetry, loop detector pool, MCP adapters).
- Slim `index.js` `initApp()` to load config, call `createEngine()`, start the engine transport, and register shutdown; `runShutdown()` delegates subsystem teardown to `engine.shutdown()`.
- Reconcile the `engine-core` spec's "Engine factory" and "Shutdown" requirements with the engine's actual ownership.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `engine-core`: The "Engine factory" requirement is updated to list all subsystems the factory initializes (config, telemetry, scheduler, skills, memory, session state, checkpointer, orchestrator, GC, cron, Slack, onboarding). The "Shutdown" requirement is updated to list all subsystems the engine shuts down (GC manager, loop detector pool, listeners, MCP adapters, telemetry, scheduler).

## Impact

- `src/engine/index.js` — `createEngine()` gains subsystem bootstrap; `shutdown()` gains subsystem teardown; capability object exposes new handles.
- `index.js` — `initApp()` and `runShutdown()` are slimmed to delegate subsystem ownership to the engine.
- `openspec/specs/engine-core/spec.md` — "Engine factory" and "Shutdown" requirements reconciled.
- Tests: `tests/unit/engine/abort.test.js` shows the `createEngine({ config, createOrchestrator })` injection pattern; new tests follow it.

## Non-goals

- Moving the engine WebSocket transport (`startEngineTransport`) into the engine — it remains a CLI/frontend concern in `index.js`.
- Changing the turn lifecycle, abort, resume, provider-switching, or compaction behavior.
