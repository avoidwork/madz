# Design

## Context

See proposal.md - Why. The `mcp` config schema (`src/config/schemas/mcp.js`) already accepts a `headers: z.record(z.string(), z.string()).optional()` field on the `http` and `sse` transport variants. The config loader (`src/config/loader.js`) materializes `MCP_<SERVER>_*` env vars into `mcp.<server>.*` via the `__record_subpath__` mechanism in `syncEnv`. The `MCPAdapter` in `src/tools/index.js` is constructed with the `connection` object (which includes `headers`), and `@langchain/mcp-adapters` passes `connection.headers` to the transport.

The gap: env-var names cannot contain hyphens, so encoding a header name like `X-Api-Key` into the env-var name (e.g. `MCP_FOO_HEADERS_X_API_KEY`) mangles it to `X_API_KEY` and collides with the loader's generic env-var-to-config-path mapping. The header name is lost.

## Goals / Non-Goals

**Goals:**
- Allow arbitrary HTTP header names (including hyphens) to be configured for an MCP server via a single env var.
- Decode the env-var value into a `string -> string` record that the existing `headers` schema accepts.
- Preserve existing YAML-configured headers unchanged.
- No collision with the loader's env-var-to-config-path mapping.

**Non-Goals:**
- No change to `stdio` transport (no HTTP headers).
- No change to the `headers` config schema shape.
- No new npm dependencies.
- No change to the `mcp` tool's inspection surface.

## Decisions

### Decision 1: Encode headers as base64 JSON in a single env var
`MCP_<SERVER>_HEADERS` carries a base64-encoded JSON object mapping header names to values. Base64 makes the value a single, shell-safe token (no quoting/escaping issues) and lets it express arbitrary header names — including hyphens — without encoding them into the env-var name. This avoids the underscore-mangling collision that the `MCP_<SERVER>_HEADERS_<HEADER>` name-encoding format introduced.

**Alternatives considered:**
- `MCP_<SERVER>_HEADERS_<HEADER>` name-encoding — rejected: env-var names cannot contain hyphens, so header names are mangled to underscores and collide with the loader's generic mapping.
- Plain JSON value (not base64) — rejected: JSON contains `{`, `}`, `"`, `,` which are awkward in shell env-var values; base64 is a single safe token.

### Decision 2: Decode base64 JSON in the config loader
`syncEnv` decodes base64-encoded JSON values into objects during materialization. When the decoded value is a plain object, it is set directly at the resolved dot-path. This keeps the loader generic (any config value can be expressed as base64 JSON) and localizes the decoding to the existing materialization path.

### Decision 3: Handle the record-field-with-no-trailing-segment case
`MCP_<SERVER>_HEADERS` names the record field (`headers`) with no trailing segment. The loader previously materialized such a value under an empty key (`headers: { "": ... }`). This is corrected so the value is set directly at `mcp.<server>.headers`.

## Risks / Trade-offs

- [Header name case] → HTTP headers are case-insensitive; the decoded JSON keys are used as-is, which is acceptable.
- [Header injection] → The decoded values are passed through to the transport; header names come from the operator's own config, so injection risk is limited to the operator's own environment.
- [Base64 decode ambiguity] → A value that is not valid base64 JSON is left as a plain string, so existing string env vars are unaffected.

## Migration Plan

No migration required. This is an additive capability: existing YAML-configured headers continue to work unchanged, and new env-var-derived headers are decoded at the loader boundary.

## Open Questions

None.
