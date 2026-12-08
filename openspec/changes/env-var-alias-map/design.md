# Design

## Context

See proposal.md - Why. The loader (`src/config/loader.js`) resolves config from environment variables via a schema-driven reverse map (`buildReverseMap` / `_reverseMapCache`). `syncEnv` gates every env var on a prefix allowlist and silently skips names that fail it. `_resolveEnvRecursively` maps config paths back to env var names and reads their values. `applyDotPath` is idempotent and will not overwrite an existing value.

## Goals / Non-Goals

**Goals:**
- Add an environment-only alias map that remaps externally-supplied env var names onto the env var names madz derives for config paths.
- Apply the map last, after `syncEnv` and `_resolveEnvRecursively`, so no later pass overwrites the mapped value.
- Override the destination unconditionally.
- Validate the map strictly and throw on defects.

**Non-Goals:**
- No change to `config.yaml` handling.
- No widening of the `${VAR}` grammar or naming conventions.
- No heuristic or prefix matching of variable names.
- No logging of resolved values.

## Decisions

### Decision 1: Map transport — single base64-encoded JSON env var
The map is supplied as base64-encoded JSON in a single environment variable (e.g., `MADZ_ENV_ALIAS_MAP`). This is shell-safe and expressible as one token. The operator states `{ [REAL_ENV_VAR]: [DESTINATION_ENV_VAR] }` and nothing else.

**Alternatives considered:**
- A config file or mounted `config.yaml` — rejected because a mounted `config.yaml` breaks upgradability; the feature must be environment-only.
- Multiple env vars (one per mapping) — rejected because the number of mappings is unbounded and a single token is simpler and shell-safe.

### Decision 2: Destination resolution via the existing reverse map
The map's value is an environment variable name, not a config path. Resolve it to the config dot-path madz already derives for it using the existing reverse map (`_reverseMapCache`). This reuses the schema-driven mapping and avoids duplicating the env-var-to-path logic.

**Alternatives considered:**
- Requiring the operator to supply a config dot-path — rejected because the operator knows only that one variable maps to another, not madz's internal schema.

### Decision 3: Overwrite primitive — `assignPath` from `patch.js`
`applyDotPath` is idempotent and will not overwrite an existing value. The map pass needs a write primitive that does overwrite. `assignPath` from `src/config/patch.js` assigns unconditionally and is the existing primitive for this.

**Alternatives considered:**
- Modifying `applyDotPath` to overwrite — rejected because `applyDotPath`'s idempotency is relied upon elsewhere; changing it would alter existing behavior.
- A new inline write helper — rejected as duplicating `assignPath`.

### Decision 4: Application ordering — last in `loadConfig()`
Apply the map as the final step of config-structure work in `loadConfig()`, after `syncEnv` and after `_resolveEnvRecursively`. This ordering is load-bearing: applying it earlier lets a later pass overwrite the mapped value, defeating the feature.

### Decision 5: Strict validation
Invalid base64, non-object JSON, arrays, nested objects, and empty keys or values each throw an error naming the map variable and the defect. Silently ignoring a broken map is the defect this feature exists to remove.

## Risks / Trade-offs

- [Applying the map before `_resolveEnvRecursively` would let the recursive pass overwrite the mapped value] → Apply the map last, after both `syncEnv` and `_resolveEnvRecursively`.
- [A destination env var not present in the reverse map cannot be resolved to a config path] → Handle explicitly: skip or throw with a message naming the destination. The spec requires the destination to resolve through the reverse map.
- [A source variable not set in the environment] → Do not write an undefined value; skip the mapping for that entry.
- [Validation defects silently ignored] → Throw on each defect, naming the map variable and the defect.

## Migration Plan

No migration required. The map is opt-in and environment-only. When `MADZ_ENV_ALIAS_MAP` is unset, behavior is unchanged. Rollback is achieved by unsetting the map env var.

## Open Questions

None.
