# Proposal

## Why

The TUI markdown-entry panel loader skeleton is duplicated three times: `src/tui/memoryPanel.js`, `src/tui/sessionsPanel.js`, and `src/tui/systemPanel.js` all repeat the same cancelled-flag + readdir + stat + readFile + parseFrontmatter loop inside a `useEffect`. Three copies of the same skeleton with per-panel drift is exactly the DRY violation this change tracks. Extracting a shared hook removes the boilerplate and centralizes the error/cancellation handling that is easy to get wrong per-panel.

## What Changes

- Add a shared hook `useMarkdownEntries(dir, transform)` in `src/tui/useMarkdownEntries.js` that loads `.md` entries from a directory with cancellation support, a readdir-failure fallback to an empty list, and per-file transform application.
- Refactor `src/tui/memoryPanel.js` to use the hook, preserving its existing filtering (exclude `ephemeral-*`, `reflection.md`, `clarifications.md`), sorting, and detail-loading behavior.
- Refactor `src/tui/sessionsPanel.js` to use the hook, preserving its session-specific transform (sessionId validation, topic synthesis, cron-job filtering, sorting).
- Evaluate `src/tui/systemPanel.js` against the hook shape; keep its interval polling logic since it runs on a refresh interval rather than a one-shot load.
- Add unit tests for the hook in `tests/unit/tui/`.

## Capabilities

### New Capabilities

- `tui-markdown-entry-loader`: The shared hook that loads markdown entries from a directory with cancellation support, a readdir-failure fallback to an empty list, per-file transform application, and unreadable-file skipping.

### Modified Capabilities

None — no existing spec-level behavior changes. The system panel keeps its interval polling unchanged.

## Impact

- New module: `src/tui/useMarkdownEntries.js`.
- Modified: `src/tui/memoryPanel.js`, `src/tui/sessionsPanel.js`.
- Evaluated (no change): `src/tui/systemPanel.js`.
- New tests: `tests/unit/tui/useMarkdownEntries.test.js`.
- No new dependencies — uses existing React/Ink hooks and `node:fs/promises`.

## Non-goals

- Not changing the public API or props of any panel.
- Not changing the shape of memory or session entries.
- Not refactoring `systemPanel` onto the hook if its interval polling does not fit the one-shot load shape.
- Not changing memory/session file formats or storage behavior.
