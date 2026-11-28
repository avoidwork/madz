# Proposal

## Why

Users need a fast, consistent way to inspect the configured MCP services and the tools they expose, analogous to how the `skill` tool surfaces skill bodies and supporting files. Currently there is no tool that enumerates configured MCP servers or their runtime-discovered tools, so this information is opaque and must be gathered manually from config and adapter internals.

## What Changes

- Add a new `mcp` tool that, on demand, enumerates the configured MCP servers from the `mcp` config key and lists their discovered tools via the MCP adapter.
- The tool mirrors the `skill` tool's pattern of loading content on demand rather than at startup, returning a structured summary of each configured server (transport, command/url, headers, auth provider, agents) and the tools it exposes.
- Register the `mcp` tool in `src/tools/index.js` via the dynamic-registration pattern used by the `skill` case, injecting `config.mcp` and the adapter into runtime options.
- Add unit and integration tests, plus JSDoc on all public functions.

## Capabilities

### New Capabilities
- `mcp-tool`: A tool that surfaces information about configured MCP servers and services on demand, enumerating configured servers from the `mcp` config key and listing their runtime-discovered tools via the MCP adapter.

### Modified Capabilities
- (none)

## Impact

- `src/tools/mcp/index.js` (new) — `mcpImpl` and `mcp` tool.
- `src/tools/index.js` — `TOOL_PERMISSIONS`, `TOOLS`, and a dynamic-registration `case "mcp"` block.
- `tests/unit/tools/mcp.test.js` and `tests/integration/tools/mcp.test.js` (new).
- No new npm packages expected; reuses the existing `MCPAdapter` and `mcp` config schema.

## Non-goals

- No changes to the MCP adapter itself or the `mcp` config schema.
- No new outbound surface beyond existing MCP connections.
- No new secrets introduced into config.
