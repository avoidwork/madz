# Tasks

## 1. Lossless guard in parseValue

- [ ] 1.1 Add the round-trip guard to `parseValue` in `src/config/parse.js`: coerce numeric-looking strings to Number only when `String(Number(str)) === str`; update the JSDoc.
- [ ] 1.2 Verify existing `parseValue` tests in `tests/unit/config/mutate.test.js` and `tests/unit/config/patch.test.js` still pass (adjust only the leading-zero expectation in patch.test.js, which encodes the corrupted behavior the issue removes).

## 2. Schema-aware coercion in the loader

- [ ] 2.1 Add `findSchemaForDotPath(dotPath)` to `src/config/loader.js`: walk `ConfigSchema._def.shape` by dot-path segments, indexing arrays for numeric segments, unwrapping optional/default/nullable via `_getInnerType`; return the leaf schema or `null`.
- [ ] 2.2 Add `coerceForSchema(str, schema)` to `src/config/loader.js`: string → keep string, number → Number, boolean → Boolean, unknown/null → lossless `parseValue`.
- [ ] 2.3 Wire `coerceForSchema` into `syncEnv` (replace the bare `parseValue(envValue)` call, keeping base64-JSON decoding for string results).
- [ ] 2.4 Wire `coerceForSchema` into `applyEnvAliasMap` (resolve the schema for the destination dot-path before assigning).
- [ ] 2.5 Wire `coerceForSchema` into `_resolveEnvRecursively` (resolve the schema from the accumulated path, filtered through `DROPPED_KEYS` as the env-var name is).

## 3. Tests

- [ ] 3.1 Add `parseValue` round-trip cases for `"0123456789"` and `"1234567890123456789"` (stay strings) to `tests/unit/config/mutate.test.js`.
- [ ] 3.2 Add the integration case to `tests/integration/syncEnv.test.js`: `JIRA_TOKEN=0123456789` resolves to the string `"0123456789"` at `config.jira.token`; plus number-field and boolean-field coercion cases.

## 4. Verification

- [ ] 4.1 Run `npm run test` — all tests pass.
- [ ] 4.2 Run `npm run lint` — clean.

## Workflow follow-up

- Archive this change and push the archive via the commit-push skill.