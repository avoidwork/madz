# Tasks

## 1. Move subsystem bootstrap into createEngine

- [ ] 1.1 In `src/engine/index.js`, move the telemetry init block (from `index.js` `initApp()`) into `createEngine()` after config resolution, preserving graceful degradation, and verify the engine boots with telemetry enabled and disabled.
- [ ] 1.2 In `src/engine/index.js`, move the `.env.cron` write and crontab sync blocks (from `index.js` `initApp()`) into `createEngine()`, preserving graceful degradation, and verify the engine boots with and without schedules configured.
- [ ] 1.3 In `src/engine/index.js`, move the onboarding init block (from `index.js` `initApp()`) into `createEngine()`, preserving graceful degradation, and verify the engine boots with and without a profile present.
- [ ] 1.4 In `src/engine/index.js`, move the GC manager init block (from `index.js` `initApp()`) into `createEngine()`, preserving graceful degradation, and verify the engine boots with GC enabled and disabled.
- [ ] 1.5 In `src/engine/index.js`, move the ScheduleManager load (from `index.js` `initApp()`) into `createEngine()`, and verify the engine boots and exposes the schedule manager.
- [ ] 1.6 In `src/engine/index.js`, move the Slack Socket Mode listener init (from `index.js` `initApp()`) into `createEngine()`, preserving graceful degradation, and verify the engine boots with Slack enabled and disabled.

## 2. Expose subsystem handles and extend shutdown

- [ ] 2.1 In `src/engine/index.js`, expose `scheduleManager`, `gcManager`, `gcTrigger`, `onboarding`, and `slackListener` on the engine capability object, and verify the returned object includes them.
- [ ] 2.2 In `src/engine/index.js`, extend `shutdown()` to idempotently stop the GC manager, stop the Slack listener, shut down telemetry, destroy the loop detector pool, and close MCP adapters, and verify repeated shutdown calls are no-ops.
- [ ] 2.3 In `index.js`, slim `initApp()` to load config, call `createEngine()`, start the engine transport, and register shutdown, and verify the app still boots.
- [ ] 2.4 In `index.js`, update `runShutdown()` to delegate subsystem teardown to `engine.shutdown()` and keep only the engine-transport stop, and verify shutdown completes cleanly.
- [ ] 2.5 In `index.js`, update `runInteractive()` to read `scheduleManager`, `gcManager`, `gcTrigger`, and `onboarding` from the engine capability object, and verify the TUI receives them.

## 3. Tests and spec reconciliation

- [ ] 3.1 Add a test in `tests/unit/engine/` that boots `createEngine()` with a minimal config and asserts the capability object exposes the subsystem handles, and verify the test passes.
- [ ] 3.2 Add a test in `tests/unit/engine/` that asserts `shutdown()` is idempotent and tears down owned subsystems, and verify the test passes.
- [ ] 3.3 Update `openspec/specs/engine-core/spec.md` "Engine factory" and "Shutdown" requirements to reflect the engine's actual ownership, and verify `openspec validate` passes for the change.
