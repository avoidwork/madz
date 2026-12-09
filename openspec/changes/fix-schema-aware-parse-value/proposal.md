# Proposal

## Why

`parseValue` (src/config/parse.js) coerces any numeric-looking string to a Number based on a regex alone, with no knowledge of the destination schema. Opaque tokens are corrupted: leading zeros are lost (`"0123456789"` → `123456789`), precision above 2^53 is lost, and long digit strings are destroyed. A numeric-only token for a `z.string()` field (e.g. `jira.token`) fails zod validation and aborts startup — a credential-integrity failure (issue #2321).

## What Changes

- `parseValue` gains a lossless round-trip guard: numeric-looking strings are coerced to Number only when `String(Number(str)) === str`; lossy candidates stay strings.
- New schema-aware coercion in `src/config/loader.js`: a helper resolves the destination zod type for a config dot-path and coerces env values accordingly (string stays string, number becomes Number, boolean becomes Boolean).
- The three env-resolution call sites that already know the destination dot-path (`syncEnv`, `applyEnvAliasMap`, `_resolveEnvRecursively`) use schema-aware coercion, falling back to the lossless `parseValue` when the destination type is unknown (passthrough sections, dynamic record keys).
- Tests: round-trip cases for `"0123456789"` and `"1234567890123456789"`; integration case `JIRA_TOKEN=0123456789` resolves to the string `"0123456789"` at `config.jira.token`.

## Non-goals

- Changing `parseValue`'s signature or its boolean/number/string heuristic for lossless inputs.
- Reworking the env-var-to-dot-path reverse mapping itself.
- Changing runtime mutation (`applyDotPathMutation`) semantics beyond the shared lossless guard.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `env-config-materialization`: env values materialized into config are coerced according to the destination schema's type; a numeric-only value destined for a `z.string()` field stays a string byte for byte, and lossy numeric coercions are refused when the destination type is unknown.

## Impact

- `src/config/parse.js` — lossless round-trip guard in `parseValue`.
- `src/config/loader.js` — new schema-lookup and coercion helpers; wired into `syncEnv`, `applyEnvAliasMap`, `_resolveEnvRecursively`.
- `tests/unit/config/mutate.test.js`, `tests/integration/syncEnv.test.js` — new test cases.
- No API, dependency, or config-schema changes.