# Proposal

## Why

The vector indexing include/exclude default lists are hardcoded in three places while `src/vector/fileFilters.js` already exports `DEFAULT_INCLUDE`/`DEFAULT_EXCLUDE`/`getDefaultMaxFileSize()`. The copies have drifted: `index.js` excludes 3 directories while `src/tools/code/indexCode.js` excludes 9. The same project can therefore be indexed differently depending on which path runs it — a latent behavioral bug.

## What Changes

- Import `DEFAULT_INCLUDE`, `DEFAULT_EXCLUDE`, and `getDefaultMaxFileSize()` from `src/vector/fileFilters.js` in `index.js` and `src/tools/code/indexCode.js`, replacing the hardcoded arrays.
- Reconcile the config schema default in `src/config/schemas/vector.js` to match the canonical constants.
- The canonical 9-entry `DEFAULT_EXCLUDE` is authoritative — the broader, safer list (excludes coverage, dist, .venv, .cache, .next, .turbo), preventing indexing of sensitive directories.
- Explicit project config overrides (include/exclude/maxFileSize) still win over the defaults.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `indexing`: The default exclude list is now the canonical 9-entry `DEFAULT_EXCLUDE` from `src/vector/fileFilters.js`, applied consistently across all indexing paths (CLI and tool), so the same project indexes identically regardless of entry point.

## Impact

- `index.js`, `src/tools/code/indexCode.js`, `src/config/schemas/vector.js`.
- No API or dependency changes.

## Non-goals

- No change to the canonical constants in `fileFilters.js`.
- No change to explicit per-project overrides.
