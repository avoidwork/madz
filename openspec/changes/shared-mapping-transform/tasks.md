# Tasks

## 1. Shared helper

- [ ] 1.1 Add an exported `applyMapping(data, rules)` function to `src/tools/common.js` implementing the recursive remap (flat key remap + nested dot-path support), and verify it is importable from `src/tools/common.js`
- [ ] 1.2 Harden `applyMapping` against prototype pollution by skipping `__proto__` and `constructor` rule keys, and verify a unit test asserts these keys are not written to the result

## 2. Refactor json tool

- [ ] 2.1 Refactor `transformJson` in `src/tools/json/index.js` to parse input and mapping, validate rules (preserving `Invalid mapping JSON` and `Mapping must be an object with key-value pairs` messages), then delegate to `applyMapping`, and verify the existing json tool tests pass unchanged

## 3. Refactor yaml tool

- [ ] 3.1 Refactor `transformYaml` in `src/tools/yaml/index.js` to parse input and mapping, validate rules (preserving the same error messages), then delegate to `applyMapping`, and verify the existing yaml tool tests pass unchanged

## 4. Refactor data tool

- [ ] 4.1 Refactor the `jsonToCsv` mapping step in `src/tools/data/index.js` to use `applyMapping` per record, preserving the `Invalid mapping JSON` error message, and verify the existing data tool tests pass unchanged (including the `toString` non-own-property test)

## 5. Unit tests

- [ ] 5.1 Add an `applyMapping` describe block to `tests/unit/tools/common.test.js` covering flat remap, nested dot-path, missing keys, null/undefined values, arrays of objects, empty rules object, rules with non-string values, deeply nested paths through null intermediates, and prototype-pollution safety, and verify the new tests pass

## 6. Integration verification

- [ ] 6.1 Run `npm run test`, `npm run lint`, and `npm run coverage`, and verify all three pass with the existing json/yaml/data tool tests unchanged

## Workflow follow-up

- Archive the OpenSpec change and sync any delta specs into `openspec/specs/` (handled by the create-feature pipeline after implementation).
