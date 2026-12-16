# Proposal

## Why

The tools layer is the public surface the agent calls, yet 9 exported symbols in `src/tools/` carry no immediately-preceding JSDoc comment. This is inconsistent with the rest of the codebase, where exported functions and constants are documented, and makes the tool contract harder to reason about.

## What Changes

- Add a JSDoc block immediately preceding each of the 9 affected exported symbols in `src/tools/`.
- Reposition the existing `parseFormula` JSDoc in `src/tools/spreadsheet/formulaParser.js` so it directly precedes the function (it currently sits above the import).
- No runtime behavior, signatures, or logic changes.

Affected symbols:
- `src/tools/calendar/index.js` — `findFreeSlots`
- `src/tools/spreadsheet/formulaParser.js` — `parseFormula`
- `src/tools/config/index.js` — `config`
- `src/tools/code/code.js` — `code`
- `src/tools/index.js` — `buildToolConfig`
- `src/tools/image/index.js` — `image`
- `src/tools/api/rateLimiter.js` — `DEFAULT_RATE_LIMIT`
- `src/tools/process/index.js` — `processTracker`
- `src/tools/session/search.js` — `searchSchema`

## Capabilities

This is a pure documentation change with no spec-level behavior changes, so `skip_specs: true` is set in `.openspec.yaml`.

### New Capabilities

None.

### Modified Capabilities

None.

## Impact

- Affected code: the 9 source files listed above in `src/tools/`.
- No API, dependency, or system changes.
- Tests and lint must continue to pass.

## Non-goals

- No changes to tool behavior, signatures, or logic.
- No changes to unrelated files outside the 9 listed.
- No new documentation tooling or generation pipeline.
