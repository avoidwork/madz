# Proposal

## Why

The recursive key-mapping `transform` engine is duplicated near-verbatim between the json and yaml tools (~35 lines each), with a third, weaker copy of the remap logic inside the data tool. Any bug fix or new mapping semantics must currently be made in up to three places, which is a maintenance hazard and a source of drift.

## What Changes

- Add an exported `applyMapping(data, rules)` helper to `src/tools/common.js` implementing the recursive remap (including nested dot-path support).
- Refactor `src/tools/json/index.js` `transformJson` to call `applyMapping` after parsing.
- Refactor `src/tools/yaml/index.js` `transformYaml` to call `applyMapping` after parsing.
- Refactor `src/tools/data/index.js` `jsonToCsv` mapping step to adopt `applyMapping`, verifying its flatter semantics are a subset.
- Preserve existing validation and error messages: "Invalid mapping JSON", "Mapping must be an object with key-value pairs".
- Add unit tests for `applyMapping` in `tests/unit/tools/common.test.js`.
- Confirm no prototype pollution via `__proto__`/`constructor` keys.

## Capabilities

### New Capabilities

None. This is a pure refactor with no spec-level behavior change.

### Modified Capabilities

None. No requirement changes — only implementation details move to a shared location.

## Impact

- `src/tools/common.js` — new `applyMapping` export.
- `src/tools/json/index.js`, `src/tools/yaml/index.js`, `src/tools/data/index.js` — use the shared helper.
- `tests/unit/tools/common.test.js` — new tests.
- No API, dependency, or external behavior changes.

## Non-goals

- No change to tool schemas, action names, or error message text.
- No change to the data tool's CSV output semantics.
- No cross-tool imports (yaml importing json's transform) — rejected as coupling.
