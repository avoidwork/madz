# Tasks

## 1. Map reader

- [x] 1.1 Add a module-level constant naming the map environment variable (`MADZ_ENV_ALIAS_MAP`) in `src/config/loader.js` and verify it is exported or referenced by the reader
- [x] 1.2 Add a reader function that reads the map env var, treats an unset variable as "no map", decodes base64 JSON, and validates it strictly (invalid base64, non-object JSON, arrays, nested objects, empty keys or values each throw an error naming the map variable and the defect) and verify the unit tests for each defect pass

## 2. Destination resolution & application

- [x] 2.1 Resolve the map's value (`DESTINATION_ENV_VAR`) to the config dot-path madz already derives for it via the existing reverse map, and verify the destination resolution unit test passes
- [x] 2.2 Read the source variable's (`REAL_ENV_VAR`) value from the environment at resolution time and write it to the destination path using an overwrite primitive (`assignPath` from `src/config/patch.js`), and verify the source-supplies-value and override-destination unit tests pass
- [x] 2.3 Apply the map as the final step of config-structure work in `loadConfig()` — after `syncEnv` and after `_resolveEnvRecursively` — and verify the last-application ordering unit test passes

## 3. Tests

- [x] 3.1 Add unit tests to `tests/unit/config_loader.test.js` covering decode, each validation defect, allowlist bypass, source-supplies-value, override-destination, last-application ordering, and unset map, and verify `npm run test` passes for the loader suite
- [x] 3.2 Add an integration test to `tests/integration/syncEnv.test.js` covering the mapped variable landing at the destination (including overwrite of an existing value), and verify it passes

## 4. Documentation

- [x] 4.1 Add a section to `docs/CONFIGURATION.md` following the existing env-var table format, stating the map is supplied entirely through the environment, that `config.yaml` is never edited or mounted for it, that both sides are environment variable names, that the destination resolves the path while the source supplies the value, that it is applied last, that it holds names only and never values, and that applying it overrides the destination, and verify the documented env var is described

## 5. Verification

- [x] 5.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all pass with no regressions

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
