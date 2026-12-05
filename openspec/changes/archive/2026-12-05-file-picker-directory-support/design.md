# Design

## Context

The `@` file picker (`src/tui/filePicker.js`) globs the active project directory with `fast-glob` using `onlyFiles: true`, so directories never appear. The glob result is cached, sorted by `sortFiles` (length, then locale collation), filtered by case-insensitive substring match, and rendered in a rotating window of `MAX_VISIBLE` entries. Selection calls `replaceToken` with the selected path. See proposal.md for motivation.

Constraints: Node.js built-ins only (no new npm packages); `EXCLUDED_DIRS` patterns must keep pruning; `followSymbolicLinks: false` and `deep: 10` stay as-is; existing file-selection behavior must be byte-for-byte unchanged.

## Goals / Non-Goals

**Goals:**
- Include directories in the picker's listing.
- Distinguish directories visually with a trailing `/`.
- Preserve the trailing separator on directory selection.
- Keep file selection behavior unchanged.

**Non-Goals:**
- No changes to `src/tools/discovery/index.js` or `src/tools/file/index.js`.
- No icon/color-scheme changes beyond the trailing `/`.
- No changes to `MAX_FILES`, `MAX_VISIBLE`, `EXCLUDED_DIRS`, `replaceToken`, or `inputArea.js`.

## Decisions

### 1. Flip `onlyFiles: true` → `onlyFiles: false`

The single switch that excludes directories is `onlyFiles: true` in the glob call (~line 144). Flipping it is the minimal change; `EXCLUDED_DIRS` continue to prune excluded directories from the listing.

*Alternative considered:* keep `onlyFiles: true` and run a second glob for directories — rejected as redundant I/O and more complex caching.

### 2. Mark directories with a trailing `/` in the cached list

After the glob, determine which entries are directories and append a trailing `/` to those entries in the cached list. The marker flows through `sortFiles` (plain string sort — `/` is just a character) and the substring filter unchanged, and renders naturally in the list. Directory detection uses `fs.promises.stat` on each globbed path (built-in, no new dependency).

*Alternative considered:* render the marker at render time only — rejected because the filter and sort would then operate on unmarked paths and the marker would not be part of the cached list the selection handler reads.

### 3. Selection preserves the trailing separator

The Enter handler already passes the selected entry to `replaceToken`. Because directory entries carry the trailing `/` in the cached list, a selected directory is inserted with its separator preserved — no change to the handler's logic is required beyond ensuring the marked path is what gets inserted.

*Alternative considered:* strip the `/` on insert — rejected because the agent needs an unambiguous directory path.

### 4. Path safety

Entries come from a glob rooted at `cwd`, so selected paths cannot escape the picker root via `..`. Symlinked directories are listed but not followed (`followSymbolicLinks: false`), so a symlink entry is inserted as the symlink path itself.

## Risks / Trade-offs

- [Large repos with many directories] → The `MAX_FILES` cap (20000) already bounds the cached list; directory entries count against it.
- [Symlinked directories] → Listed but not followed; the symlink path is inserted as-is. Documented behavior.
- [Trailing `/` affects sort order] → `/` is a normal character in the length/locale sort; ordering remains deterministic.
- [Empty directories] → Included by the glob; verified by a test.