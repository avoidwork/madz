# Tasks

## 1. Migrate vector fileFilters helpers

- [x] 1.1 In `src/vector/fileFilters.js`, import `logger` from `../shared/logger.js` and replace the `warn()` body to call `logger.warn(msg)`, removing the `[vector] warn:` prefix and trailing newline. Verify no `process.stderr.write` remains in `warn`.
- [x] 1.2 In `src/vector/fileFilters.js`, replace the `debug()` body to preserve the `process.env.DEBUG.includes("vector")` gate and call `logger.debug(msg)`, removing the `[vector] debug:` prefix and trailing newline. Verify no `process.stderr.write` remains in `debug`.

## 2. Migrate TUI uncaught-exception handler

- [x] 2.1 In `src/tui/conversationArea.js`, replace the `process.stderr.write(\`Uncaught error: ...\`)` in the uncaught-exception handler with `logger.error(...)`, preserving the `process.exit(1)` and the terminal-restore `process.stdout.write`. Verify the handler logs via `logger.error`.

## 3. Add tests

- [x] 3.1 Add unit tests for `src/vector/fileFilters.js` `warn`/`debug` asserting they route through the structured logger with the correct level (mock the logger). Verify tests pass.
- [x] 3.2 Add a test for the TUI uncaught-exception handler logging via `logger.error`. Verify tests pass.

## 4. Verify

- [x] 4.1 Run `npm run test` and confirm all tests pass.
- [x] 4.2 Run `npm run lint` and confirm no lint errors.
- [x] 4.3 Run `npm run coverage` and confirm coverage is maintained.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
