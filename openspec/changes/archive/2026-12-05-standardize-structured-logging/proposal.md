# Proposal

## Why

The codebase has a structured pino logger (`src/shared/logger.js`) with leveled, PII-redacted, dual-file output, but several modules bypass it and write raw text to `process.stderr`. This produces unstructured, non-redacted, non-leveled output inconsistent with the rest of the application.

## What Changes

- Migrate `src/vector/fileFilters.js` `warn()` and `debug()` helpers from `process.stderr.write` to the structured `logger.warn`/`logger.debug`, preserving the `DEBUG=vector` gating in `debug()`.
- Migrate the TUI uncaught-exception handler in `src/tui/conversationArea.js` from `process.stderr.write` to `logger.error`.
- Preserve intentional user-facing stdout output in `src/tui/app.js` (terminal restore) and `index.js` (conversational streaming) unchanged.
- Add unit tests asserting the migrated paths route through the structured logger.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `system-logger`: Add a requirement that all application logging (vector pipeline and TUI error handlers) flows through the structured `logger` singleton rather than raw `process.stderr`/`process.stdout` writes, while preserving intentional user-facing terminal output.

## Impact

- `src/vector/fileFilters.js` — `warn`/`debug` wrappers route through `logger`.
- `src/tui/conversationArea.js` — uncaught-exception handler logs via `logger.error`.
- Callers in `src/vector/indexer.js`, `src/vector/embedder.js`, `src/vector/store.js` are unchanged (thin wrappers preserved).
- Tests added for the migrated paths.

## Non-goals

- Not changing `src/tui/app.js` terminal-restore output or `index.js` conversational output.
- Not refactoring callers to use `logger` directly (thin wrappers kept to minimize churn).
- Not changing the `logger` singleton itself.
