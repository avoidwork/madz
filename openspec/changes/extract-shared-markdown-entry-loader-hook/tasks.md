# Tasks

## 1. Shared Hook

- [ ] 1.1 Create `src/tui/useMarkdownEntries.js` exporting `useMarkdownEntries(dir, transform)` that loads `.md` entries with cancellation support, readdir-failure fallback to empty list, and unreadable-file skipping; verify `npm run lint` passes on the new file
- [ ] 1.2 Add unit tests in `tests/unit/tui/useMarkdownEntries.test.js` covering entries loaded from a fixture dir, missing dir yields empty list without throwing, cancellation on unmount prevents state updates, and directory with no `.md` files yields empty list; verify the new test passes

## 2. Refactor Panels

- [ ] 2.1 Refactor `src/tui/memoryPanel.js` to use the hook, preserving its filtering (exclude `ephemeral-*`, `reflection.md`, `clarifications.md`), sorting, and detail-loading behavior; verify existing memoryPanel tests pass
- [ ] 2.2 Refactor `src/tui/sessionsPanel.js` to use the hook, preserving its session-specific transform (sessionId validation, topic synthesis, cron-job filtering, sorting); verify existing sessionsPanel tests pass
- [ ] 2.3 Evaluate `src/tui/systemPanel.js` against the hook shape and confirm it keeps its interval polling; verify existing systemPanel tests pass

## 3. Verification

- [ ] 3.1 Run `npm run test` and verify all tests pass
- [ ] 3.2 Run `npm run lint` and verify lint passes

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
