# Design

## Context

See proposal.md - Why. The telemetry initialization block in `index.js` is duplicated verbatim in `doBootstrap()` and in the `--index-code` branch of `main()`. Both blocks dynamically import `./src/telemetry/provider.js`, call `initTelemetry(config.telemetry)`, capture the tracer into the module-level `tracer` binding, capture `shutdownTelemetry` into the module-level `shutdownFn` binding, and warn on failure via `logger`. This is a pure refactor with no spec-level behavior change.

## Goals / Non-Goals

**Goals:**
- Extract the shared telemetry init block into a single module-level helper in `index.js`.
- Have both `doBootstrap()` and the `--index-code` branch of `main()` invoke the helper.
- Preserve the existing graceful-degradation semantics (never throws, warns on failure).
- Preserve the `if (config.telemetry?.enabled)` guard so behavior is unchanged when telemetry is disabled.

**Non-Goals:**
- No change to telemetry provider behavior or configuration.
- No new dependencies.
- No logging or persisting of telemetry endpoints/keys.
- No changes to any file other than `index.js`.

## Decisions

**Decision: Extract a module-level `async function initTelemetryGraceful()` helper.**

The helper contains the shared block verbatim:

```js
async function initTelemetryGraceful() {
    try {
        const { initTelemetry, getTracer, shutdownTelemetry } =
            await import("./src/telemetry/provider.js");
        await initTelemetry(config.telemetry);
        tracer = getTracer();
        shutdownFn = shutdownTelemetry;
    } catch (err) {
        logger.warn(`[telemetry] Failed to initialize: ${err.message}`);
    }
}
```

- **Rationale:** Centralizes the telemetry setup so future changes are made in one place. The helper is defined at module scope so both call sites can reach it, reusing the existing module-level `config`, `tracer`, `shutdownFn`, and `logger` bindings.
- **Alternatives considered:** Keeping the guard inside the helper vs. at the call site. The guard (`if (config.telemetry?.enabled)`) is kept at each call site to preserve the exact current control flow and avoid changing behavior when telemetry is disabled. The helper itself is unconditional and relies on the caller's guard.

**Decision: Preserve call-site ordering.**

- In `doBootstrap()`, the telemetry init currently runs after storage directory setup and before cron sync / onboarding. The helper call replaces the inline block in place, preserving ordering.
- In `main()`'s `--index-code` branch, telemetry init currently runs after `loadConfig()` and before `runIndexCode()`. The helper call replaces the inline block in place, preserving ordering.

## Risks / Trade-offs

- [Risk] The helper could be called without the guard if a future call site forgets it → Mitigation: the guard remains at both existing call sites; the helper's behavior is unchanged and the refactor is scoped to the two known call sites.
- [Risk] Behavior change if the helper is placed in a scope that cannot reach `config`/`tracer`/`shutdownFn`/`logger` → Mitigation: the helper is defined at module scope, where all four bindings are in scope.
