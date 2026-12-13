# Tasks

## 1. Shared helper

- [x] 1.1 Add exported `applyMapping(data, rules)` to `src/tools/common.js` implementing the recursive remap (flat, nested dot-path, arrays, null/undefined passthrough) with prototype-pollution guard on `__proto__`/`constructor` keys, and verify the new unit tests in `tests/unit/tools/common.test.js` pass

## 2. Refactor tools

- [x] 2.1 Refactor `src/tools/json/index.js` `transformJson` to call `applyMapping` after parsing and verify existing json tool tests pass unchanged
- [x] 2.2 Refactor `src/tools/yaml/index.js` `transformYaml` to call `applyMapping` after parsing and verify existing yaml tool tests pass unchanged
- [x] 2.3 Refactor `src/tools/data/index.js` `jsonToCsv` mapping step to adopt `applyMapping` and verify existing data tool tests pass unchanged (CSV output identical)

## 3. Verification

- [x] 3.1 Run the full relevant test suite (json, yaml, data, common) and lint, and verify all pass
