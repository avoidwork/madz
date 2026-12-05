# Proposal

## Why

The `@` file picker currently surfaces only files (`onlyFiles: true` in the glob), so there is no way to hand a directory to the agent through this flow. Users who want the agent to work on a directory as a unit are blocked; directory-scoped workflows require this capability.

## What Changes

- Include directory entries in the picker's listing by changing the glob from `onlyFiles: true` to `onlyFiles: false`.
- Visually distinguish directories from files by appending a trailing `/` to directory entries in the cached list.
- Preserve the trailing separator when a directory is selected with Enter, so the agent receives an unambiguous directory path.
- Keep existing file-selection behavior unchanged.
- Update `docs/FEATURES.md` and `docs/TUI_FLOWS.md` to describe directory support.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `tui-file-path-autocomplete`: The "File list from cwd" requirement changes from files-only (`onlyFiles: true`) to files-and-directories, with directory entries marked by a trailing `/`. The "Selection replaces @ token" requirement is extended so a selected directory path retains its trailing separator.

## Impact

- `src/tui/filePicker.js` — glob call (~line 144), directory post-processing, Enter handler (~lines 222-228). `EXCLUDED_DIRS` and `sortFiles` unchanged.
- `src/tui/inputArea.js` — imports `FilePicker`/`shouldOpenPicker`; no changes expected.
- `tests/unit/tui/filePicker.test.js` — new cases for directory inclusion, directory selection, and exclusion pruning.
- `tests/integration/` — new end-to-end picker test against a fixture directory tree.
- `docs/FEATURES.md` (~line 318) and `docs/TUI_FLOWS.md` (~line 515) — documentation updates.
- No new npm dependencies; Node.js built-ins (`fs`) only.

## Non-goals

- No changes to `src/tools/discovery/index.js` or `src/tools/file/index.js` glob/exclusion conventions.
- No icon or color-scheme changes beyond the trailing `/` separator.
- No changes to `MAX_FILES` cap, `MAX_VISIBLE` window, or `EXCLUDED_DIRS` patterns.
- No changes to `replaceToken` itself or to the `inputArea.js` integration.