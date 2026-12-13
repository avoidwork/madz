# Proposal

## Why

The TUI markdown-entry panel loader skeleton is duplicated three times: `memoryPanel.js`, `sessionsPanel.js`, and `systemPanel.js` all repeat the same cancelled-flag + readdir + stat + readFile + parseFrontmatter loop inside a useEffect. The same async-load-with-cancellation pattern is pasted into three panels.

## What Changes

- Create `src/tui/useMarkdownEntries.js` exporting `useMarkdownEntries(dir, transform)`.
- The hook handles the cancelled flag, readdir failure fallback, .md file filter, and the stat/readFile/parseFrontmatter loop, returning `{entries, loading, error}`.
- Refactor `memoryPanel.js` and `sessionsPanel.js` to use the hook.
- Keep `systemPanel.js`'s interval polling logic (different shape — gatherSystemInfo, not markdown entries).

## Capabilities

### New Capabilities

None. Pure refactor with no spec-level behavior change.

### Modified Capabilities

None. No requirement changes.

## Impact

- `src/tui/useMarkdownEntries.js` — new hook.
- `src/tui/memoryPanel.js`, `src/tui/sessionsPanel.js` — use the hook.
- No API, dependency, or external behavior changes.

## Non-goals

- No change to systemPanel's interval polling.
- No change to panel rendering or entry shapes.
