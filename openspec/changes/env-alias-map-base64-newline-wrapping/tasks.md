# Tasks

## 1. Implementation

- [ ] 1.1 In `src/config/loader.js` (`readEnvAliasMap`), strip all whitespace from the raw `MADZ_ENV_ALIAS_MAP` value before the strict base64 check and decoding: `const raw = (process.env[ENV_ALIAS_MAP_VAR] ?? "").replace(/\s+/g, "")`, keeping the existing empty/unset early-return and the strict character check unchanged. Verify: existing unit tests in `tests/unit/config_loader.test.js` pass and the new wrapping test passes.
- [ ] 1.2 Add the test "accepts base64 with newline wrapping" to the env alias map block in `tests/unit/config_loader.test.js`: encode a map, insert `\n` every 76 characters, assert `readEnvAliasMap()` decodes it to the original object. Verify: `npm run test` passes with the new test.

## 2. Documentation

- [ ] 2.1 Update the `MADZ_ENV_ALIAS_MAP` example in `docs/CONFIGURATION.md` to use `base64 -w0` with a `| tr -d '\n'` portability note for BSD, and note that whitespace/newlines in the value are tolerated. Verify: the documented example matches the fixed behavior and the "Strict validation" bullet remains accurate.

## 3. Verification

- [ ] 3.1 Run `npm run test` and `npm run lint`; both must pass with no regressions. Verify: clean exit from both commands.

## Workflow follow-up

- Archive this change via the openspec-archive-change workflow after implementation is verified.