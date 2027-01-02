# Tasks

## 1. Engine factory bootstrap

- [ ] 1.1 Move telemetry init, cron `.env.cron` write + crontab sync, onboarding, GC manager, scheduler, and Slack listener bootstrap into `createEngine()` in `src/engine/index.js`, preserving graceful degradation, and verify the engine tests pass
- [ ] 1.2 Expose `scheduleManager`, `onboarding`, `gcManager`, and `gcTrigger` on the returned capability object and verify the engine capability object includes them

## 2. Entry point integration

- [ ] 2.1 Update `index.js` `initApp()` to delegate subsystem bootstrap to `createEngine()` and consume `scheduleManager`, `onboarding`, `gcManager`, `gcTrigger` from the engine object, and verify the app starts without crashing
- [ ] 2.2 Update `index.js` `runShutdown()` to delegate subsystem teardown to `engine.shutdown()` and stop only the engine transport, and verify shutdown is idempotent

## 3. Engine shutdown

- [ ] 3.1 Update `src/engine/index.js` `shutdown()` to tear down the GC manager, Slack listener, and telemetry it now owns, and verify the engine shutdown test passes

## 4. Spec reconciliation

- [ ] 4.1 Update `openspec/specs/engine-core/spec.md` "Engine factory" and "Shutdown" requirements to describe the engine owning telemetry, scheduler, GC, cron, Slack, and onboarding, and verify `openspec validate` passes

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
