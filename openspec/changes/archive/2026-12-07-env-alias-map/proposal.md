# Proposal

## Why

An enterprise egress gateway that injects provider secrets on outbound requests names its
variables under its own convention, not madz's. `syncEnv()` gates every environment variable
on a prefix allowlist and skips a non-matching name with a bare `continue` — no log, no
error. The result is a silent, asymmetric failure: `GITHUB_TOKEN` resolves and `GH_TOKEN`
does not, with nothing in the output distinguishing the two cases. A deployment where the
gateway owns the naming has no supported way to place those secrets.

## What Changes

- Add an explicit env-var alias map: a stated mapping from arbitrary env var names to madz
  config dot-paths, consulted before the prefix-allowlist gate in `syncEnv()`.
- Transport the map as a single base64-encoded JSON object in an environment variable, so it
  is shell-safe and expressible as one token. Decode with the existing `decodeBase64Json`
  helper.
- **BREAKING** (malformed input only): a malformed alias map now throws with a message naming
  the specific defect, instead of being silently ignored. Silent ignoring is the defect being
  fixed. Well-formed input is unaffected.
- Assign alias-resolved values as strings, bypassing `parseValue()` so a numeric-looking
  secret is not coerced to a `Number`.
- Make alias-vs-YAML precedence explicit: an explicit YAML value wins, logged at debug level.
- Document the map in `docs/CONFIGURATION.md`, stating that it holds names only, never values.

## Capabilities

### New Capabilities

- `env-alias-map`: Explicit translation of arbitrarily-named environment variables — such as
  those injected by an enterprise egress gateway — onto madz config dot-paths at config load,
  including transport, validation, precedence, and the no-coercion guarantee.

### Modified Capabilities

- `env-config-materialization`: The prefix-allowlist scenario gains a preceding alias lookup.
  A variable named in the alias map is placed at its mapped dot-path regardless of whether its
  first segment passes the allowlist; the allowlist continues to govern every other variable
  unchanged.

## Impact

- `src/config/loader.js` — alias decode, validation, and consultation inside `syncEnv()`.
- `src/config/config.js` — no schema change; the map is env-only and is not committed.
- `tests/unit/config/` — unit tests for decode, validation, resolution, precedence, and the
  no-coercion guarantee.
- `docs/CONFIGURATION.md` — a new section following the existing env-var table format.

Unaffected by design: outbound URL allowlist enforcement (`src/sandbox/urlFilter.js`), the
`api` tool's `resolveCredential()` (`src/tools/api/index.js`), and the legacy `${VAR}`
passthrough in `_resolveEnvRecursively()`. The map carries variable *names*, never secret
*values*, and no decoded value is logged at any level.

## Non-goals

- Changing where an outbound request may go, or how a credential is transmitted.
- Changing the `api` tool's credential resolution, which already accepts arbitrary names.
- Consolidating or removing the legacy `${VAR}` passthrough.
- Storing, caching, or logging secret values anywhere.
- Heuristic or fuzzy derivation of config paths from env var names. The mapping is stated.