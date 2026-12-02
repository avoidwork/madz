# Design

## Context

See proposal.md - Why. The `mcp` config schema (`src/config/schemas/mcp.js`) already accepts a `headers: z.record(z.string(), z.string()).optional()` field on the `http` and `sse` transport variants. The config loader (`src/config/loader.js`) already materializes `MCP_<SERVER>_HEADERS_<HEADER>` env vars into `mcp.<server>.headers.<header>` via the `__record_subpath__` mechanism in `syncEnv`. The `MCPAdapter` in `src/tools/index.js` is constructed with the `connection` object (which includes `headers`), and `@langchain/mcp-adapters` passes `connection.headers` to the transport.

The only gap is header-name encoding: env-var names cannot contain hyphens, so `MCP_FOO_HEADERS_X_API_KEY` materializes as the config key `X_API_KEY` (underscore), which does not match the intended HTTP header `X-API-KEY`.

## Goals / Non-Goals

**Goals:**
- Normalize env-var-derived header names so underscores map to hyphens.
- Validate normalized header names as RFC 7230 tokens (guard against CRLF/header injection).
- Apply normalization at the adapter boundary so the transport sends the correct headers.
- Preserve existing YAML-configured hyphenated headers unchanged.

**Non-Goals:**
- No change to `stdio` transport (no HTTP headers).
- No change to the `headers` config schema shape.
- No new npm dependencies.
- No change to the `mcp` tool's inspection surface.

## Decisions

### Decision 1: Normalize at the adapter boundary, not in the loader
The config loader's `syncEnv` is a generic schema-driven materializer shared by all config sections. Injecting MCP-specific header-name normalization there would couple a generic subsystem to MCP semantics. Instead, normalize in `src/tools/index.js` at the point where the `connection` object is passed to `MCPAdapter`. This keeps the loader generic and localizes the MCP-specific concern.

**Alternatives considered:**
- Normalize in the loader — rejected: couples generic config materialization to MCP header semantics.
- Normalize in a new `src/tools/mcp/headers.js` parser — viable, but the headers already flow through the config; a separate parser would duplicate the loader's materialization. The normalization is a small pure function applied to the already-materialized `headers` record.

### Decision 2: Underscore-to-hyphen mapping for env-derived header names
Env-var names cannot contain hyphens. The loader materializes `MCP_FOO_HEADERS_X_API_KEY` as the config key `X_API_KEY`. Normalize by replacing underscores with hyphens (`X_API_KEY` → `X-API-KEY`). HTTP header names are case-insensitive, so the resulting name is a valid header regardless of case. YAML-configured headers that already use hyphens pass through unchanged (no underscore present, so no transformation).

**Alternatives considered:**
- Leave underscore keys as-is — rejected: produces invalid HTTP header names.
- Camel-case conversion — rejected: adds complexity without benefit; underscore-to-hyphen is the minimal, predictable mapping.

### Decision 3: Validate header names as RFC 7230 tokens
Header names must match the RFC 7230 `token` production to prevent header/CRLF injection. A header name containing a space, CR, LF, or other non-token character is rejected (the header is dropped and a warning logged) rather than sent on the outbound request.

## Risks / Trade-offs

- [Header name case] → HTTP headers are case-insensitive; normalization preserves the case of the env-derived name, which is acceptable.
- [Header injection] → RFC 7230 token validation rejects names with CR/LF/space, preventing injection.
- [Empty header values] → Empty values are handled gracefully; the header is included with an empty value or dropped without crashing.

## Migration Plan

No migration required. This is an additive capability: existing YAML-configured headers continue to work unchanged, and new env-var-derived headers are normalized at the adapter boundary.

## Open Questions

None.
