# Design

## Context

See proposal.md — Why. The constraints that shape the approach:

- `syncEnv()` (`src/config/loader.js:294-464`) iterates `process.env` and gates each variable
  on `prefixSet`, built from `KNOWN_SECTIONS` plus the first segment of every reverse-mapped
  name. A non-matching name hits a bare `continue` at line 360.
- Four resolution strategies run in order after the gate: reverse-map lookup, indexed-array
  stripping, record-pattern matching, then `_derivePathFromEnvName`.
- `decodeBase64Json` (line 477) already decodes base64 JSON and returns `null` on any failure.
- `parseValue` (`src/config/parse.js:6-11`) coerces `"true"`, `"false"`, and numeric strings.
- `applyDotPath` (line 109) is idempotent and refuses to overwrite a non-empty value.
- `DROPPED_KEYS` (line 18) strips container keys from derived env names, so a derived name is
  not the full dot-path.

## Goals / Non-Goals

**Goals:**

- Place an aliased variable at its stated dot-path before any derivation is attempted.
- Make a malformed map a loud failure rather than a silent skip.
- Leave every non-aliased variable on its existing path, byte-for-byte in behavior.
- Keep secret values out of config, logs, and model context.

**Non-Goals:**

- No new config section in `config.yaml`. The map is env-only.
- No change to `src/sandbox/urlFilter.js`, `src/tools/api/index.js`, or the legacy `${VAR}`
  passthrough.
- No fuzzy or prefix-based matching of variable names. Exact match only.

## Decisions

### Exact-match lookup, consulted first

The alias map is checked at the top of the `process.env` loop, before `prefixSet` is consulted
and before the reverse map. On a hit, the mapped dot-path is used and the loop moves to the
parse-and-materialize step, skipping all four derivation strategies.

*Alternative considered:* extending `_derivePathFromEnvName` to consult the map. Rejected —
that function is a last-resort fallback reached only after the other three strategies, so a
variable that happened to match a record pattern would never reach it. The map must win
outright.

*Alternative considered:* prefix or regex matching of variable names. Rejected — the spec
requires a stated mapping, and pattern matching would reintroduce the guessing that caused the
original defect.

### Decode once, at the alias variable, never recursively

The map is decoded a single time from its own environment variable. A secret whose value
happens to be valid base64 JSON is not decoded, because decoding happens only at the alias
variable and never at a resolved value.

*Alternative considered:* decoding any base64-looking value encountered during resolution.
Rejected — it would make a secret that looks like base64 ambiguous, and ambiguity in credential
handling is not acceptable.

### Distinguish absent from malformed

`decodeBase64Json` returns `null` for both "not present" and "present but broken", which is
correct for its current caller and wrong here. The new code reads the variable directly,
treats `undefined` as "no map", and throws on anything that fails to decode to a plain
string-to-string object.

*Alternative considered:* reusing `decodeBase64Json` and treating `null` as "no map". Rejected
— that is precisely the silent-skip behavior this change exists to remove.

*Alternative considered:* logging a warning and continuing. Rejected — a deployment with a
typo'd map would silently lose secrets, reproducing the original symptom under a new name.

### Validate the decoded shape strictly

The decoded value must be a plain object whose keys and values are all non-empty strings. An
array, a nested object, a number, a string, an empty key, or an empty value each throw with a
message naming the variable and the specific defect.

*Alternative considered:* coercing values with `String()` and filtering empties. Rejected —
coercion hides the misconfiguration instead of surfacing it.

### Bypass `parseValue` for alias-resolved values

An alias-resolved value is assigned as a string and does not pass through `parseValue`. The
general parser exists to let YAML-shaped config be expressed as env vars; a credential is not
config-shaped and must survive intact.

*Alternative considered:* applying `parseValue` and documenting the coercion. Rejected — a
purely numeric API key arriving as a `Number` would fail downstream type checks in ways that
are difficult to trace back to the loader.

### Precedence follows `applyDotPath`, made explicit

An explicit YAML value wins, because `applyDotPath` already refuses to overwrite a non-empty
value. The change adds a debug-level record naming the variable and the path when the override
occurs, so the precedence is discoverable.

*Alternative considered:* letting the alias win. Rejected — a deployment could have its
behavior changed by an environment variable without editing config, which is the opposite of
`config.yaml` being the single source of truth.

### Env-only transport, no schema change

The map is read from the environment and is not added to `ConfigSchema`. Adding it would make
it a committed, reviewable artifact, but the map describes a deployment's naming, not the
project's configuration.

*Alternative considered:* a `config.yaml` section. Rejected for now — it would put deployment-
specific naming into the repository. Revisit if a deployment needs the map committed.

## Risks / Trade-offs

- **A typo'd map now fails the load** → The error names the variable and the defect, so the
  fix is immediate. This is a deliberate behavior change for malformed input only.
- **An alias naming a path outside `ConfigSchema`** → It passes the map but fails
  `validateConfig` at line 736 with a Zod error. The Zod message is legible; no extra handling
  is added, and the spec's "names only" requirement means a secret in the value position is
  rejected before it can become a path.
- **`DROPPED_KEYS` confusion** → An operator writing the stripped form (`OPENAI_API_KEY` for
  `providers.openai.credentials.apiKey`) would target the wrong path. The documentation states
  that the map targets the full dot-path.
- **Log leakage** → No resolved value is logged at any level. The debug record names the
  variable and the path only.
- **Behavior change for existing deployments** → None for well-formed input. A deployment with
  no alias variable set behaves exactly as before.

## Migration Plan

No migration. The map is optional and absent by default. Deployments that do not set the alias
variable see no change. Rollback is removing the variable; no state is persisted.

## Open Questions

None. The transport, validation, precedence, and coercion decisions are all resolved above and
are reflected in the specs.