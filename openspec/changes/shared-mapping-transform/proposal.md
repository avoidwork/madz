# Proposal

## Why

The recursive key-mapping `transform` engine is duplicated near-verbatim between the json and yaml tools (~35 lines each), with a third, weaker copy of the remap logic inside the data tool. Any bug fix or feature (e.g. new mapping semantics) must currently be made in up to three places. This change extracts a single shared helper and refactors all three tools to use it, eliminating the triplication.

## What Changes

- Add an exported `applyMapping(data, rules)` function to `src/tools/common.js` implementing the recursive remap (flat key remap + nested dot-path support).
- Refactor `transformJson` in `src/tools/json/index.js` to delegate to `applyMapping` after parsing and validation.
- Refactor `transformYaml` in `src/tools/yaml/index.js` to delegate to `applyMapping` after parsing and validation.
- Refactor the data tool's `jsonToCsv` mapping step in `src/tools/data/index.js` to use `applyMapping`, verifying its flatter semantics are a subset of the shared helper's behavior.
- Add unit tests for `applyMapping` in `tests/unit/tools/common.test.js`.

This is a pure refactor: no behavior changes. The existing validation contract (non-null, non-array object rules) and error messages (`Invalid mapping JSON`, `Mapping must be an object with key-value pairs`) are preserved exactly, so existing json/yaml/data tool tests pass unchanged.

## Capabilities

### New Capabilities

None. This is a pure refactor with no spec-level behavior change; `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Impact

- **Code**: `src/tools/common.js` (add `applyMapping`); `src/tools/json/index.js` (`transformJson`); `src/tools/yaml/index.js` (`transformYaml`); `src/tools/data/index.js` (`jsonToCsv`).
- **Tests**: `tests/unit/tools/common.test.js` (add `applyMapping` suite). Existing json/yaml/data tool tests must pass unchanged.
- **Dependencies**: None added.

## Non-goals

- No change to the behavior of any existing action.
- No change to the filter/access/parse/serialize logic of the three tools.
- No new capabilities beyond the shared helper.
