# Design

## Context

See proposal.md - Why. `index.js` currently contains the telemetry initialization block verbatim in two places: `doBootstrap()` (lines 202-212) and the `--index-code` branch of `main()` (lines 718-728). Both blocks guard on `config.telemetry?.enabled`, dynamically import `./src/telemetry/provider.js`, destructure `{ initTelemetry, getTracer, shutdownTelemetry }`, call `await initTelemetry(config.telemetry)`, assign the module-level `tracer = getTracer()` and `shutdownFn = shutdownTelemetry`, and warn on failure. The module-level state (`config`, `tracer`, `shutdownFn`, `logger`) already exists in index.js.

## Goals / Non-Goals

**Goals:**
- Extract the shared telemetry initialization into a single module-level helper `initTelemetryGraceful()`.
- Call the helper from both `doBootstrap()` and the `--index-code` branch of `main()`.
- Preserve exact behavior: graceful degradation on import/init failure, no credential/endpoint logging.

**Non-Goals:**
- No change to `src/telemetry/provider.js`.
- No change to telemetry behavior, options, or failure handling.
- No change to the `telemetry` spec requirements.

## Decisions

**Decision: Module-level `async function initTelemetryGraceful()` in index.js.**
The helper is a `function` declaration, so it is hoisted and can be referenced from both `doBootstrap()` and `main()` regardless of definition order. It reads the existing module-level `config`, `tracer`, `shutdownFn`, and `logger` state directly — no parameters are introduced, keeping the call sites minimal (`await initTelemetryGraceful();`).

**Alternative considered: Move telemetry init into `src/telemetry/provider.js` as an `initFromConfig(config)` wrapper.**
Rejected. Keeping the helper in index.js matches the existing structure where module state (`tracer`, `shutdownFn`) lives at the index.js module level. Moving it would require threading state across module boundaries for no behavioral gain.

**Decision: `skip_specs: true`.**
This is a pure refactor with no spec-level behavior change. The existing `telemetry` capability already covers "Early Telemetry Initialization". No requirement changes, so no spec delta is warranted.

## Risks / Trade-offs

- [Helper must preserve graceful degradation] → The helper retains the `try/catch` that logs `logger.warn(\`[telemetry] Failed to initialize: ${err.message}\`)` on import or init failure.
- [Helper must not log or persist telemetry credentials/endpoints] → The helper only logs the error message on failure; it does not log config values.
- [Function hoisting dependency] → Using a `function` declaration (not a `const` arrow) guarantees hoisting, so the helper is callable from both call sites regardless of textual order.

## Migration Plan

No migration. Pure refactor; behavior is unchanged. Rollback is a revert of the single commit.

## Open Questions

None.
