# Proposal

## Why

Some MCP servers and downstream services authenticate with bearer tokens that must be sent in a custom HTTP header rather than the conventional `Authorization` header. The `mcp` tool currently has no way to inject such headers, which blocks integration with these services.

## What Changes

- Add config-driven support for custom HTTP headers on the `mcp` tool via a single environment variable per server, `MCP_<NAME>_HEADERS`, whose value is a base64-encoded JSON object mapping header names to values (e.g. `MCP_FOO_HEADERS` = base64 of `{"X-Api-Key":"secret","X-Tenant-Id":"tenant-1"}`).
- Encode the headers as base64 JSON so the env-var value is a single, shell-safe token that can express arbitrary HTTP header names (including hyphens) without colliding with the loader's env-var-to-config-path mapping. Header names are real HTTP header names — no underscore mangling, no decode step, no collision with the loader's camelCase convention.
- The config loader's `syncEnv` decodes base64-encoded JSON values into objects and materializes them directly into `mcp.<server>.headers`, which the existing `headers: z.record(z.string(), z.string())` schema already accepts.
- Add unit tests covering base64 decoding, arbitrary header names with hyphens, and multiple headers per server.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-config-surface`: The `http`/`sse` MCP server `headers` field is populated from a base64-encoded JSON `MCP_<SERVER>_HEADERS` environment variable, decoded by the config loader into a `string -> string` record and passed to the MCP adapter.

## Impact

- `src/config/loader.js` — `syncEnv` decodes base64-encoded JSON values into objects and materializes `MCP_<SERVER>_HEADERS` into `mcp.<server>.headers`; also handles the record-field-with-no-trailing-segment case.
- `src/config/schemas/mcp.js` — `headers` field already present on `http`/`sse`; no schema change required.
- `src/tools/index.js` — `MCPAdapter` construction point where the `connection` object (including `headers`) is passed to the adapter; no change required.
- `@langchain/mcp-adapters` — passes `connection.headers` to the transport; no change.
- No new npm dependencies.

## Non-goals

- No changes to `stdio` transport (no HTTP headers).
- No change to the existing `headers` config schema shape.
- No change to the `mcp` tool's inspection surface beyond what already exists.
