# Design

## Context

See proposal.md - Why. `index.js` contains a verbatim-duplicated telemetry initialization block in `doBootstrap()` and in the `--index-code` branch of `main()`. The module already holds the relevant state (`config`, `tracer`, `shutdownFn`) at module scope, and `logger` is imported at module scope.

## Goals / Non-Goals

**Goals:**
- Introduce a single module-level helper that encapsulates the shared telemetry init block.
- Route both call sites through the helper so the block exists exactly once.

**Non-Goals:**
- No change to `src/telemetry/provider.js`.
- No change to telemetry behavior, options, or failure-handling semantics.
- No new dependencies.

## Decisions

- **Keep the helper in `index.js`** rather than moving it into `src/telemetry/provider.js` as an `initFromConfig(config)` wrapper. Rationale: the module state (`tracer`, `shutdownFn`) lives in `index.js` as live bindings, so a helper here can assign them directly. This is the minimal, lowest-risk change and matches the existing structure. Alternative considered and rejected: moving init into the provider module would require exporting state or a callback, increasing surface area for no benefit.
- **Define the helper at module scope** (not nested inside a function) so both `doBootstrap()` and `main()` can invoke it. It references the module-level `config`, `tracer`, `shutdownFn`, and `logger` bindings directly, without shadowing them with locals.
- **Preserve graceful degradation**: the helper keeps the `try/catch` that logs `logger.warn("[telemetry] Failed to initialize: ...")` on import/init failure, and remains a no-op when `config.telemetry?.enabled` is falsy.

## Risks / Trade-offs

- [Risk] The helper must not shadow module-level `tracer`/`shutdownFn` with local variables, or the live bindings won't be updated. → Mitigation: assign directly to the module-level bindings; verified by the existing bootstrap/index-code tests and by grep confirming the block appears once.
- [Risk] Behavior drift if the helper's guard or failure handling differs from the original. → Mitigation: the helper body is an exact copy of the original block; `npm run test` and `npm run lint` verify no regression.
