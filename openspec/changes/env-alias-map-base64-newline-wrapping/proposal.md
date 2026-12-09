# Proposal

## Why

`readEnvAliasMap()` validates `MADZ_ENV_ALIAS_MAP` against the single-line pattern
`/^[A-Za-z0-9+/]*={0,2}$/`, but GNU `base64` wraps output at 76 columns by default —
so any alias map larger than ~57 bytes of JSON encodes to multiple lines and fails
startup with "invalid base64 encoding" even though the input is valid base64. The
documented example in `docs/CONFIGURATION.md` only works because its one-entry map
happens to fit on one line. This is a doc-vs-code mismatch that breaks the documented
recipe for operators on both GNU and BSD `base64`.

## What Changes

- Strip all whitespace from the raw `MADZ_ENV_ALIAS_MAP` value before strict base64
  validation and decoding in `src/config/loader.js` (`readEnvAliasMap`).
- Keep the strict character-class check unchanged, applied to the stripped value —
  genuinely invalid base64 still throws an error naming the map variable.
- Treat whitespace-only input as "no map" (consistent with unset/empty behavior).
- Update the `docs/CONFIGURATION.md` example to use `base64 -w0` with a
  `| tr -d '\n'` portability note, and note that whitespace is tolerated.
- Add a unit test: a base64 map wrapped with `\n` every 76 characters decodes
  correctly.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `env-var-alias-map`: The "Strict validation of the map" requirement changes —
  whitespace (including newlines from `base64` line wrapping) is stripped before
  validation, so wrapped base64 is accepted while invalid base64 still throws.

## Impact

- **Code:** `src/config/loader.js` — `readEnvAliasMap()` only; no other validation
  or application logic changes.
- **Docs:** `docs/CONFIGURATION.md` — env alias map example and tolerance note.
- **Tests:** `tests/unit/config_loader.test.js` — one new test in the env alias map
  block; all existing tests must pass unchanged.
- **Security:** No new attack surface — stripping removes only characters outside
  the base64 alphabet; the strict alphabet check is unchanged.

## Non-goals

- Changing the strict base64 character validation itself or its round-trip rationale.
- Changing any other alias-map validation (JSON object shape, empty keys/values).
- Changing the alias-map application logic or resolution order.