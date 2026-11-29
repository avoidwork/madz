# mcp-tool Specification

## Purpose

Lets users inspect the configured MCP servers and the tools they expose on demand, so MCP service configuration and runtime-discovered tools are discoverable without manual inspection of config and adapter internals.

## Requirements

### Requirement: Enumerate configured MCP servers

The system SHALL provide an `mcp` tool that, on demand, enumerates the configured MCP servers from the `mcp` config key and returns a structured summary of each server. The tool SHALL dispatch on an `action` enum (`list` | `tokens`), and the enumeration behavior SHALL be available as `action: "list"`.

#### Scenario: List configured servers

- **WHEN** the `mcp` tool is invoked with `action: "list"` and no server filter
- **THEN** the tool returns a structured summary of each configured server, including its transport, command/url, headers, auth provider, and agents

#### Scenario: No configured servers

- **WHEN** the `mcp` tool is invoked with `action: "list"` and no MCP servers are configured
- **THEN** the tool returns an empty summary without error

#### Scenario: Default action is list

- **WHEN** the `mcp` tool is invoked without an `action` key
- **THEN** the tool behaves as `action: "list"` and returns the enumeration summary

### Requirement: List discovered tools per server

The system SHALL list each configured server's runtime-discovered tools via the MCP adapter, matching tools to their server by the server-name prefix used at registration.

#### Scenario: Server exposes tools

- **WHEN** a configured server has discovered tools
- **THEN** the tool lists those tools under the corresponding server

#### Scenario: Server exposes zero tools

- **WHEN** a configured server exposes no discovered tools
- **THEN** the tool returns an empty tools list for that server without error

### Requirement: Filter by server name

The system SHALL accept an optional server name filter that limits the enumeration to a single configured server. The `server` field SHALL be optional for `action: "list"` and REQUIRED for `action: "tokens"`.

#### Scenario: Filter to a specific server

- **WHEN** the `mcp` tool is invoked with `action: "list"` and a `server` name filter matching a configured server
- **THEN** the tool returns only that server's summary and tools

#### Scenario: Filter to an unknown server

- **WHEN** the `mcp` tool is invoked with `action: "list"` and a `server` name filter that matches no configured server
- **THEN** the tool returns an empty result without error

#### Scenario: tokens requires a server

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and no `server` name
- **THEN** the tool rejects the invocation with a validation error

### Requirement: Handle unreachable servers gracefully

The system SHALL not crash when a configured MCP server is unreachable, returning a graceful result instead.

#### Scenario: Unreachable server

- **WHEN** a configured MCP server is unreachable
- **THEN** the `mcp` tool returns a graceful result without throwing

### Requirement: Retrieve MCP auth status and token store contents

The system SHALL provide an `mcp` tool `action: "tokens"` that, for a single named server, reads the persisted token store keyed by server name and reports whether a token entry exists, whether the access token is present and valid (not expired), the access token value, whether a refresh token is present, and the `expires_at`/`expires_in` when available.

#### Scenario: Valid token present

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and a `server` name that has a valid, unexpired access token in the token store
- **THEN** the tool reports the token entry exists, the access token is present and valid, the access token value, refresh-token presence, and the expiry fields

#### Scenario: No token in store

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and a `server` name that has no token entry in the token store
- **THEN** the tool reports no token entry exists without error

#### Scenario: Expired token

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and a `server` name whose access token has expired
- **THEN** the tool reports the token entry exists but the access token is not valid

#### Scenario: Missing server entry

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and a `server` name that matches no entry in the token store
- **THEN** the tool reports no token entry exists without error

#### Scenario: Malformed token store

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and the token store file is missing or malformed
- **THEN** the tool returns a graceful result reporting no valid token without throwing
