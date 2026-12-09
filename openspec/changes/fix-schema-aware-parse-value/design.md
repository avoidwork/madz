# Design

## Context

See proposal.md — Why. `parseValue` (src/config/parse.js) coerces numeric-looking strings via regex with no schema knowledge. Three call sites in `src/config/loader.js` run env values through it: `syncEnv` (~line 456), `applyEnvAliasMap` (~line 595), and `_resolveEnvRecursively` (~line 678). All three already know the destination dot-path. The loader already introspects zod v4 schemas (`_getInnerType`, `buildReverseMap`), so schema-aware coercion reuses existing machinery. Zod v4 type names are lowercase strings (`"string"`, `"number"`, `"boolean"`).

## Goals / Non-Goals

**Goals:**
- Numeric-only values destined for `z.string()` fields stay strings byte for byte.
- Numeric values for `z.number()` fields become Numbers; `"true"`/`"false"` for `z.boolean()` fields become booleans.
- No corruption is possible anywhere in the pipeline, even when the destination type is unknown (lossless guard).
- Existing `parseValue` test expectations keep passing.

**Non-Goals:**
- Changing `parseValue`'s signature or boolean handling.
- Reworking the reverse map or the prefix allowlist.
- Changing `applyDotPathMutation` semantics beyond the shared lossless guard.

## Decisions

1. **Schema-aware coercion (issue option 1) as primary, lossless guard (option 2) as fallback.** The issue calls option 1 the correct fix; option 2 alone would still coerce `"42"` for a string field. The guard covers paths with no resolvable schema (passthrough `providers`, dynamic record keys, heuristic fallback paths) where refusing lossy coercion is the safe behavior.
2. **New helpers live in `src/config/loader.js`, not `parse.js`.** `findSchemaForDotPath(dotPath)` walks `ConfigSchema._def.shape` segment by segment (numeric segments index into arrays, unwrapping optional/default/nullable via `_getInnerType`); `coerceForSchema(str, schema)` maps the resolved zod type name to a coercion and delegates unknown types to `parseValue`. Keeping them in loader.js avoids a circular import (parse.js must not import config.js) and colocates schema introspection with the existing `_getInnerType`/`buildReverseMap` code.
3. **`parseValue` keeps its heuristic but gains the round-trip guard.** `String(Number(str)) === str` rejects `"0123456789"`, `"1234567890123456789"`, and `"123456789012345678901234"` while accepting `"42"`, `"3.14"`, `"-5"`, `"0"`. This is strictly safer and satisfies the existing test suite (which contains no leading-zero or precision-loss expectations in mutate.test.js).
4. **`_resolveEnvRecursively` resolves the schema from its accumulated path**, filtered through `DROPPED_KEYS` the same way the env-var name is, so `providers.openai.credentials.apiKey`-style paths still resolve where the schema exists and fall back otherwise.

## Risks / Trade-offs

- [Schema lookup misses dynamic/passthrough paths] → Lossless guard fallback: worst case is the old behavior minus corruption; nothing gets worse.
- [Zod internals (`_def`) could change across versions] → Same introspection pattern is already used by `buildReverseMap`; failures degrade to the fallback.
- [`applyDotPathMutation` (runtime `:config set`) now refuses lossy numeric strings] → Intended: setting `jira.token` to `0123456789` via TUI must not corrupt the token; zod validation downstream would have rejected the Number anyway.

## Migration Plan

No migration. Behavior change is strictly a corruption fix; rollback is a revert of one branch.