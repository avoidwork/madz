# Proposal

## Why

The TUI markdown-entry panel loader skeleton is duplicated across three panels: `src/tui/memoryPanel.js`, `src/tui/sessionsPanel.js`, and `src/tui/systemPanel.js` all repeat the same cancelled-flag + readdir + stat + readFile + parseFrontmatter loop inside a `useEffect`. Three copies of the same skeleton with per-panel drift is a DRY violation that makes the error/cancellation handling easy to get wrong in one panel while another stays correct.

## What Changes

- Add a shared `useMarkdownEntries(dir, transform)` hook in `src/tui/hooks.js` that owns the cancelled flag, `.md` filtering, `readdir` failure fallback, and per-file error skipping, returning `{ entries, loading }`.
- Refactor `src/tui/memoryPanel.js` to use the hook, passing a transform that preserves its existing ephemeral/system-file exclusion and timestamp-descending sort.
- Refactor `src/tui/sessionsPanel.js` to use the hook, passing a transform that preserves its session-ID validation and topic synthesis.
- Leave `src/tui/systemPanel.js` unchanged: its `gatherSystemInfo` polling shape (interval-driven, single info object) does not match the markdown-entry loader.
- Add unit tests for the hook in `tests/unit/tui/`.

## Capabilities

### New Capabilities

None — this is a pure refactor with no spec-level behavior change. `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Impact

- `src/tui/hooks.js` — new `useMarkdownEntries` hook.
- `src/tui/memoryPanel.js` — refactored to use the hook; unused imports removed.
- `src/tui/sessionsPanel.js` — refactored to use the hook; unused imports removed.
- `tests/unit/tui/` — new hook tests.
- No public API, dependency, or config changes.

## Non-goals

- No change to `systemPanel.js` interval logic.
- No change to panel rendering, selection, or navigation behavior.
- No parallelization of file loading (load semantics preserved).
