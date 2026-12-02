# Proposal

## Why

Some MCP servers and downstream services authenticate with bearer tokens that must be sent in a custom HTTP header rather than the conventional `Authorization` header. The `mcp` tool currently has no way to inject such headers, which blocks integration with these services.

## What Changes

- Add config-driven support for custom HTTP headers on the `mcp` tool via environment variables following the pattern `MCP_<NAME>_HEADERS_<HEADER-NAME>`, where `<NAME>` identifies the MCP server instance and `<HEADER-NAME>` maps to the outgoing header name.
- Normalize env-var-derived header names so underscores map to hyphens (e.g. `MCP_FOO_HEADERS_X_API_KEY` → header `X-API-KEY`), since env-var names cannot contain hyphens. This is the missing piece: the config loader already materializes `MCP_<SERVER>_HEADERS_<HEADER>` into `mcp.<server>.headers.<header>`, but the resulting key is underscore-separated and does not match the intended HTTP header.
- Validate header names against RFC 7230 token rules to guard against header/CRLF injection.
- Add unit and integration tests covering env-var parsing, underscore-to-hyphen mapping, empty values, and multiple headers per server.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-config-surface`: The `http`/`sse` MCP server `headers` field is extended so that header names derived from `MCP_<SERVER>_HEADERS_<HEADER>` environment variables are normalized (underscores to hyphens) and validated as RFC 7230 tokens before being passed to the MCP adapter.

## Impact

- `src/config/schemas/mcp.js` — `headers` field already present on `http`/`sse`; no schema change required.
- `src/config/loader.js` — `syncEnv` already materializes `MCP_<SERVER>_HEADERS_<HEADER>`; normalization applied at the adapter boundary.
- `src/tools/index.js` — `MCPAdapter` construction point where the `connection` object (including `headers`) is passed to the adapter; normalization applied here.
- `@langchain/mcp-adapters` — passes `connection.headers` to the transport; no change.
- No new npm dependencies.

## Non-goals

- No changes to `stdio` transport (no HTTP headers).
- No change to the existing `headers` config schema shape.
- No change to the `mcp` tool's inspection surface beyond what already exists.
