# Proposal

## Why

The vector indexing include/exclude default lists are hardcoded in three places while `src/vector/fileFilters.js` already exports `DEFAULT_INCLUDE`/`DEFAULT_EXCLUDE`, and the copies have drifted. `index.js` excludes 3 directories while `src/tools/code/indexCode.js` excludes 9, so the same project can be indexed differently depending on which code path runs it. This is a latent behavioral bug.

## What Changes

- Import `DEFAULT_INCLUDE`, `DEFAULT_EXCLUDE`, and `getDefaultMaxFileSize()` from `src/vector/fileFilters.js` in `index.js` and `src/tools/code/indexCode.js`.
- Replace the hardcoded include/exclude/maxFileSize default arrays in both call sites with the canonical constants.
- Preserve the `||` fallback so explicit per-project config overrides still win.
- Leave `src/config/schemas/vector.js` as-is: it already matches the canonical 9-entry exclude list, and importing from `fileFilters.js` there would create a circular dependency (`fileFilters.js` → `config/loader.js` → `config/config.js` → `schemas/vector.js`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `indexing`: The default exclude list used by the CLI vector indexing path (`index.js`) is broadened from the drifted 3-entry list to the canonical 9-entry `DEFAULT_EXCLUDE`, and both the CLI and tool paths now source their defaults from the shared `fileFilters` constants.

## Impact

- `index.js` — CLI vector indexing path now uses the canonical defaults.
- `src/tools/code/indexCode.js` — tool path now uses the canonical defaults.
- `src/vector/fileFilters.js` — unchanged; already the source of truth.
- `src/config/schemas/vector.js` — unchanged; already converged.
- Tests asserting the old drifted exclude list must be updated.

## Non-goals

- Not changing the canonical constants themselves.
- Not moving defaults into `config.yaml`.
- Not introducing a circular import into the config schema.
