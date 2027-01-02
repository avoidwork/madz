# Design

## Context

See proposal.md — Why. The `createEngine()` factory currently owns only the agent bootstrap and turn lifecycle; process-level subsystems (telemetry, scheduler, GC, cron, Slack, onboarding) are initialized by `index.js`'s `initApp()`. The `engine-core` spec's "Engine factory" requirement declares the factory SHALL initialize all subsystems, so the engine must become self-contained.

## Goals / Non-Goals

**Goals:**

- Move the process-level subsystem bootstrap into `createEngine()` so the headless engine is self-contained.
- Expose the initialized subsystems on the capability object so the TUI in `index.js` can still consume them.
- Reconcile the `engine-core` spec to describe the engine owning these subsystems.

**Non-Goals:**

- The engine WebSocket transport (`src/engine/transport.js`) stays in `index.js`.
- No change to turn lifecycle, provider switching, or session introspection.

## Decisions

**Decision: Make the engine self-contained (move bootstrap into createEngine).**

The issue guidance offers two options: move the bootstrap into `createEngine()`, or reconcile the spec to the current split. The `engine-core` spec's "Engine factory" requirement explicitly lists telemetry, scheduler, GC, cron, Slack, and onboarding as subsystems the factory SHALL initialize, and the "Shutdown" requirement lists GC manager, listeners, and telemetry as subsystems the engine SHALL shut down. The intended contract is therefore a self-contained engine. Moving the bootstrap into `createEngine()` aligns implementation with the spec.

**Decision: Expose subsystems on the capability object.**

The TUI in `index.js` consumes `scheduleManager`, `onboarding`, `gcManager`, and `gcTrigger` from module-level state. After moving bootstrap into the engine, these must be exposed on the returned capability object so `index.js` can read them from `engine.scheduleManager`, `engine.onboarding`, `engine.gcManager`, and `engine.gcTrigger`. This keeps the TUI integration intact without duplicating initialization.

**Decision: Preserve graceful degradation.**

Each subsystem init remains wrapped in try/catch so a failing subsystem (e.g., telemetry, Slack listener) degrades gracefully rather than crashing the engine. Telemetry initializes first so bootstrap failures are traced.

**Decision: Engine shutdown owns the subsystems it now initializes.**

The engine's `shutdown()` tears down the GC manager, Slack listener, and telemetry it now owns, in addition to the existing loop detector pool and MCP adapters. `index.js`'s `runShutdown()` delegates to `engine.shutdown()` and stops only the engine transport.

## Risks / Trade-offs

- [Moving bootstrap into the engine changes init ordering] → Preserve the existing ordering: telemetry first, then cron, onboarding, GC, scheduler, Slack. Verify the app still starts.
- [TUI depends on module-level subsystem state] → Expose the subsystems on the capability object and update `index.js` to read them from the engine.
- [Double shutdown of subsystems] → Engine `shutdown()` is idempotent; `index.js` `runShutdown()` delegates to `engine.shutdown()` and no longer stops subsystems directly.
