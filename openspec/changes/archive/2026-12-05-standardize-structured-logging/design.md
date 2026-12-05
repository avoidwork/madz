# Design

## Context

See proposal.md - Why. The structured `logger` singleton in `src/shared/logger.js` already provides leveled, PII-redacted, dual-file output. The vector pipeline (`src/vector/fileFilters.js`) and the TUI uncaught-exception handler (`src/tui/conversationArea.js`) bypass it with raw `process.stderr.write`.

## Goals / Non-Goals

**Goals:**
- Route vector `warn`/`debug` and the TUI uncaught-exception handler through the structured logger.
- Preserve the `DEBUG=vector` gating semantics for `debug()`.
- Keep exported `warn`/`debug` signatures stable so callers are unchanged.

**Non-Goals:**
- Refactoring callers (`indexer.js`, `embedder.js`, `store.js`) to use `logger` directly.
- Changing the `logger` singleton itself.
- Touching intentional user-facing stdout output in `app.js`/`index.js`.

## Decisions

**Decision: Keep thin `fileFilters` wrappers rather than updating all callers.**
The `warn`/`debug` helpers are exported and consumed by three modules. Keeping them as thin wrappers that delegate to `logger` minimizes churn and centralizes the `DEBUG=vector` gating in one place. Alternative considered: updating every caller to import `logger` directly — rejected because it touches more files and spreads the gating logic.

**Decision: Preserve the `DEBUG=vector` gate inside `debug()`.**
The gate is an existing behavioral contract. It stays in the wrapper so `logger.debug` is only invoked when the env var includes "vector".

**Decision: Use `logger.error` for the TUI uncaught handler.**
`logger.error` is already never-throw, so the handler remains safe even if the logger is unavailable. The terminal-restore `process.stdout.write` is terminal control, not logging, and stays unchanged.

## Risks / Trade-offs

- [Logger unavailable in uncaught handler] → `logger.error` is never-throw and falls back to guarded stderr internally.
- [Behavior change in debug output format] → The `[vector]` prefix and trailing newline are removed; the logger adds structure. This is the intended standardization.
