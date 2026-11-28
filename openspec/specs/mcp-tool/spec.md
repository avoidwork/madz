# mcp-tool Specification

## Purpose

Lets users inspect the configured MCP servers and the tools they expose on demand, so MCP service configuration and runtime-discovered tools are discoverable without manual inspection of config and adapter internals.

## Requirements

### Requirement: Enumerate configured MCP servers

The system SHALL provide an `mcp` tool that, on demand, enumerates the configured MCP servers from the `mcp` config key and returns a structured summary of each server.

#### Scenario: List configured servers

- **WHEN** the `mcp` tool is invoked with no server filter
- **THEN** the tool returns a structured summary of each configured server, including its transport, command/url, headers, auth provider, and agents

#### Scenario: No configured servers

- **WHEN** the `mcp` tool is invoked and no MCP servers are configured
- **THEN** the tool returns an empty summary without error

### Requirement: List discovered tools per server

The system SHALL list each configured server's runtime-discovered tools via the MCP adapter, matching tools to their server by the server-name prefix used at registration.

#### Scenario: Server exposes tools

- **WHEN** a configured server has discovered tools
- **THEN** the tool lists those tools under the corresponding server

#### Scenario: Server exposes zero tools

- **WHEN** a configured server exposes no discovered tools
- **THEN** the tool returns an empty tools list for that server without error

### Requirement: Filter by server name

The system SHALL accept an optional server name filter that limits the enumeration to a single configured server.

#### Scenario: Filter to a specific server

- **WHEN** the `mcp` tool is invoked with a `server` name filter matching a configured server
- **THEN** the tool returns only that server's summary and tools

#### Scenario: Filter to an unknown server

- **WHEN** the `mcp` tool is invoked with a `server` name filter that matches no configured server
- **THEN** the tool returns an empty result without error

### Requirement: Handle unreachable servers gracefully

The system SHALL not crash when a configured MCP server is unreachable, returning a graceful result instead.

#### Scenario: Unreachable server

- **WHEN** a configured MCP server is unreachable
- **THEN** the `mcp` tool returns a graceful result without throwing
