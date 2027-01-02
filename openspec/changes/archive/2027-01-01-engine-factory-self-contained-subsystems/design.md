# Design

## Context

See proposal.md - Why. The `createEngine()` factory in `src/engine/index.js` currently owns only the agent bootstrap and turn lifecycle; process-level subsystems (telemetry, scheduler, GC, cron, Slack, onboarding) are initialized by `index.js` `initApp()`. The `engine-core` spec requires the factory to initialize all subsystems and to shut them all down idempotently.

## Goals / Non-Goals

**Goals:**

- Make `createEngine()` own the full subsystem bootstrap so the headless engine is self-contained.
- Expose the newly-owned subsystem handles on the engine capability object so the TUI/CLI can consume them.
- Make `shutdown()` idempotently tear down every subsystem the engine owns.
- Reconcile the `engine-core` spec's "Engine factory" and "Shutdown" requirements.

**Non-Goals:**

- Moving the engine WebSocket transport (`startEngineTransport`) into the engine. It is a frontend transport, not a subsystem the `engine-core` spec lists, and remains a CLI concern in `index.js`.
- Changing turn lifecycle, abort, resume, provider-switching, or compaction behavior.

## Decisions

**Decision: Move subsystem bootstrap into `createEngine()`.** The subsystem init blocks currently in `index.js` `initApp()` (telemetry, `.env.cron` write, crontab sync, onboarding, GC manager, ScheduleManager, Slack listener) are relocated into `createEngine()` after config resolution and before the orchestrator is built. Each block keeps its existing graceful-degradation try/catch so a missing telemetry config, missing Slack token, or unavailable GC does not fail engine boot.

**Decision: Expose subsystem handles on the capability object.** `createEngine()` returns `scheduleManager`, `gcManager`, `gcTrigger`, `onboarding`, and `slackListener` alongside the existing bindings. `index.js` `runInteractive()` reads these from `engine` instead of module-level state. This keeps the TUI/CLI decoupled from subsystem ownership while preserving the existing prop contract.

**Decision: Extend `shutdown()` to own subsystem teardown.** `shutdown()` now stops the GC manager, stops the Slack listener, shuts down telemetry, destroys the loop detector pool, and closes MCP adapters — all idempotently via the existing `handleShutdown` wrapper. `index.js` `runShutdown()` delegates subsystem teardown to `engine.shutdown()` and keeps only the engine-transport stop.

**Decision: Keep the engine transport in `index.js`.** The transport is a frontend-facing server, not a subsystem the spec enumerates. Moving it would conflate transport lifecycle with subsystem ownership and is out of scope.

**Alternatives considered:** Updating the spec to reflect the current split instead of moving code. Rejected — the issue's guidance and the spec's intent favor a self-contained engine; the spec is reconciled to the engine's actual ownership after the move.

## Risks / Trade-offs

- [Subsystem init now runs inside the engine factory] → Each block keeps its try/catch so a failure degrades gracefully and does not prevent engine boot.
- [TUI/CLI previously read module-level handles] → The capability object now exposes them; `index.js` is updated to read from `engine`, preserving the prop contract.
- [Shutdown ordering] → `shutdown()` tears down subsystems in a safe order (GC, Slack, telemetry, loop detector pool, MCP adapters) and remains idempotent via the shared `handleShutdown` promise.
- [Testability] → Subsystem init must tolerate a minimal test config (no telemetry, no Slack token, no schedules). The existing `createEngine({ config, createOrchestrator })` injection pattern is preserved.
