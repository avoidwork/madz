# Tasks

## 1. Shared helper

- [ ] 1.1 Add exported `applyMapping(data, rules)` to `src/tools/common.js` implementing the recursive remap (flat string remap, nested dot-path remap, element-wise array recursion, null/undefined passthrough), validating rules is a non-null non-array object and throwing `Error("Mapping must be an object with key-value pairs")` otherwise, using `Object.prototype.hasOwnProperty.call` for key lookups. Verify with `node -e` that it exports and transforms a sample object.

## 2. Refactor tools

- [ ] 2.1 Refactor `src/tools/json/index.js` `transformJson` to import `applyMapping` from `../common.js` and delegate to it, preserving `JSON parse error`, `Invalid mapping JSON`, and `Mapping must be an object with key-value pairs` messages. Verify `npm run test -- tests/unit/json.test.js` passes.
- [ ] 2.2 Refactor `src/tools/yaml/index.js` `transformYaml` to import `applyMapping` from `../common.js` and delegate to it, preserving `YAML parse error`, `Invalid mapping JSON`, and `Mapping must be an object with key-value pairs` messages. Verify `npm run test -- tests/unit/yaml.test.js` passes.
- [ ] 2.3 Refactor `src/tools/data/index.js` `jsonToCsv` mapping step to import `applyMapping` from `../common.js` and map each record via `applyMapping(record, rules)`, preserving the `Invalid mapping JSON` message. Verify `npm run test -- tests/unit/tools/data.test.js` passes.

## 3. Tests

- [ ] 3.1 Add `applyMapping` unit tests to `tests/unit/tools/common.test.js` covering flat remap, nested dot-path remap, missing/undefined paths, null/undefined passthrough, arrays of objects, empty rules object, non-object rules throwing, and prototype-pollution keys (`__proto__`, `constructor`). Verify `npm run test -- tests/unit/tools/common.test.js` passes.

## 4. Verification

- [ ] 4.1 Run the full test suite (`npm run test`) and confirm all tests pass, including the existing json/yaml/data tool tests unchanged.
- [ ] 4.2 Run `npm run lint` and `npm run coverage` and confirm no lint errors and coverage is maintained.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
