# Design

## Context

See proposal.md - Why. The `mcp` tool must enumerate configured MCP servers from the `mcp` config key and list their runtime-discovered tools via the MCP adapter, mirroring the `skill` tool's on-demand loading pattern.

## Goals / Non-Goals

**Goals:**
- Provide an `mcp` tool that returns a structured summary of configured MCP servers and their discovered tools.
- Register the tool via the dynamic-registration pattern used by the `skill` case in `src/tools/index.js`.
- Reuse the existing `MCPAdapter` and `mcp` config schema; no new npm packages.

**Non-Goals:**
- No changes to the MCP adapter or the `mcp` config schema.
- No new outbound surface beyond existing MCP connections.

## Decisions

### On-demand loading via dynamic registration
The `mcp` tool is registered through a `case "mcp"` block in `src/tools/index.js` (mirroring the `skill` case at lines 606-617) that injects `config.mcp` and the adapter into runtime options. This keeps the tool's enumeration on demand rather than at startup, matching the `skill` tool's pattern. Alternative (static registration in `TOOLS`) was rejected because the tool needs runtime access to the adapter and config that are only available during tool assembly.

### Server tool matching by name prefix
The adapter prefixes tool names with the server name (`<server>_<tool>`), so the tool derives each server's tools by filtering on that prefix. This mirrors the existing classification logic in `src/tools/index.js`. Alternative (tracking per-server tool lists separately) was rejected as it duplicates state already derivable from the prefix.

### Graceful handling of unreachable servers
The adapter is constructed with `onConnectionError: "ignore"`, so an unreachable server does not throw during discovery. The tool wraps enumeration in a try/catch and returns a graceful result, so an unreachable server surfaces as an error field rather than crashing the tool.

## Risks / Trade-offs

- [Tool name prefix collisions] → Filter strictly on the `<server>_` prefix; document the assumption that server names are unique.
- [Adapter unavailable] → The tool returns an error field when no adapter is attached, rather than throwing.

## Migration Plan

No migration required. The tool is additive and gated by the existing `mcp` config key.

## Open Questions

None.
