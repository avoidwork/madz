# Proposal

## Why

The recursive key-mapping `transform` engine is duplicated near-verbatim between the json and yaml tools (~35 lines each), with a third, weaker copy of the remap logic inside the data tool. Any bug fix or feature (e.g. new mapping semantics) must currently be made in up to three places. This change extracts a single shared helper and refactors all three tools to use it, eliminating the duplication and centralizing future mapping changes.

## What Changes

- Add an exported `applyMapping(data, rules)` helper to `src/tools/common.js` implementing the recursive remap with nested dot-path support.
- Refactor `src/tools/json/index.js` `transformJson` to delegate to `applyMapping`.
- Refactor `src/tools/yaml/index.js` `transformYaml` to delegate to `applyMapping`.
- Refactor `src/tools/data/index.js` `jsonToCsv` mapping step to delegate to `applyMapping`.
- Add unit tests for `applyMapping` in `tests/unit/tools/common.test.js`.

No public API, tool schema, or behavior changes. This is a pure refactor; the existing json/yaml/data tool tests must pass unchanged.

## Capabilities

This is a pure refactor with no spec-level behavior change, so `skip_specs: true` is set in `.openspec.yaml`. No capabilities are declared.

### New Capabilities

None.

### Modified Capabilities

None.

## Impact

- `src/tools/common.js` — new exported `applyMapping` helper.
- `src/tools/json/index.js` — import and use `applyMapping` in `transformJson`.
- `src/tools/yaml/index.js` — import and use `applyMapping` in `transformYaml`.
- `src/tools/data/index.js` — import and use `applyMapping` in `jsonToCsv`.
- `tests/unit/tools/common.test.js` — new `applyMapping` unit tests.

No new dependencies. Error messages (`Invalid mapping JSON`, `Mapping must be an object with key-value pairs`) are preserved.

## Non-goals

- No change to parse/serialize/filter/access logic.
- No change to tool schemas or public APIs.
- No new dependencies.
- No change to the data tool's CSV conversion logic beyond the mapping step.
