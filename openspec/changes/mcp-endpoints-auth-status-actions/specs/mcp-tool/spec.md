# Spec Delta

## MODIFIED Requirements

### Requirement: Enumerate configured MCP servers

The system SHALL provide an `mcp` tool that, on demand, enumerates the configured MCP servers from the `mcp` config key and returns a structured summary of each server. The tool SHALL dispatch on an `action` enum (`list` | `tokens` | `endpoints` | `auth` | `status`), and the enumeration behavior SHALL be available as `action: "list"`.

#### Scenario: List configured servers

- **WHEN** the `mcp` tool is invoked with `action: "list"` and no server filter
- **THEN** the tool returns a structured summary of each configured server, including its transport, command/url, headers, auth provider, and agents

#### Scenario: No configured servers

- **WHEN** the `mcp` tool is invoked with `action: "list"` and no MCP servers are configured
- **THEN** the tool returns an empty summary without error

#### Scenario: Default action is list

- **WHEN** the `mcp` tool is invoked without an `action` key
- **THEN** the tool behaves as `action: "list"` and returns the enumeration summary

## ADDED Requirements

### Requirement: Discover OAuth endpoints for a server

The system SHALL provide an `mcp` tool `action: "endpoints"` that, for a single named server, discovers and surfaces the OAuth endpoints and returns the resolved `authorization_endpoint` and `token_endpoint`.

#### Scenario: Resolve endpoints from RFC 8414 discovery

- **WHEN** the `mcp` tool is invoked with `action: "endpoints"` and a `server` name whose `/.well-known/oauth-authorization-server` returns `authorization_endpoint` and `token_endpoint`
- **THEN** the tool returns the resolved `authorization_endpoint` and `token_endpoint` for that server

#### Scenario: Fall back to OIDC discovery

- **WHEN** the `mcp` tool is invoked with `action: "endpoints"` and the server's `/.well-known/oauth-authorization-server` is absent but `/.well-known/openid-configuration` returns the endpoints
- **THEN** the tool returns the resolved endpoints from the OIDC discovery document

#### Scenario: Reject off-origin discovery URL

- **WHEN** the `mcp` tool is invoked with `action: "endpoints"` and the discovery URL resolves outside the configured server's origin
- **THEN** the tool rejects the invocation with an error rather than fetching the off-origin URL

#### Scenario: Reject malformed discovery response

- **WHEN** the `mcp` tool is invoked with `action: "endpoints"` and the discovery response is missing or has invalid `authorization_endpoint`/`token_endpoint` values
- **THEN** the tool returns a graceful error result without throwing

#### Scenario: endpoints requires a server

- **WHEN** the `mcp` tool is invoked with `action: "endpoints"` and no `server` name
- **THEN** the tool rejects the invocation with a validation error

### Requirement: Validate OAuth endpoint discovery

The system SHALL validate the discovery URL is within the configured server's origin (SSRF guard) and validate the discovery response shape before surfacing the endpoints.

#### Scenario: Reject off-origin discovery URL

- **WHEN** the `mcp` tool is invoked with `action: "endpoints"` and the discovery URL resolves outside the configured server's origin
- **THEN** the tool rejects the invocation with an error rather than fetching the off-origin URL

#### Scenario: Reject malformed discovery response

- **WHEN** the `mcp` tool is invoked with `action: "endpoints"` and the discovery response is missing or has invalid `authorization_endpoint`/`token_endpoint` values
- **THEN** the tool returns a graceful error result without throwing

### Requirement: Orchestrate the OAuth lifecycle for a server

The system SHALL provide an `mcp` tool `action: "auth"` that, for a single named server, orchestrates the OAuth lifecycle by checking the token store, refreshing an expired token, running the browser/device flow only when needed, and persisting the resulting tokens. The action SHALL reuse the provider's existing `refreshTokens`, `redirectToAuthorization`, and `saveTokens` primitives rather than reimplementing them.

#### Scenario: Refresh an expired token

- **WHEN** the `mcp` tool is invoked with `action: "auth"` and a `server` name whose stored access token is expired and has a refresh token
- **THEN** the tool refreshes the token via the provider and persists the rotated tokens

#### Scenario: Run the flow when no valid token exists

- **WHEN** the `mcp` tool is invoked with `action: "auth"` and a `server` name with no valid token in the store
- **THEN** the tool runs the browser/device flow via the provider and persists the resulting tokens

#### Scenario: No flow when a valid token exists

- **WHEN** the `mcp` tool is invoked with `action: "auth"` and a `server` name with a valid, unexpired token in the store
- **THEN** the tool does not run the flow and reports the existing token as valid

#### Scenario: auth requires a server

- **WHEN** the `mcp` tool is invoked with `action: "auth"` and no `server` name
- **THEN** the tool rejects the invocation with a validation error

### Requirement: Derive auth state from the token store

The system SHALL provide an `mcp` tool `action: "status"` that, for a single named server, derives and reports auth state from the token store, reusing the `tokens` logic, including whether a token entry exists, whether the access token is valid, and the resulting flow state.

#### Scenario: Report authenticated state

- **WHEN** the `mcp` tool is invoked with `action: "status"` and a `server` name with a valid, unexpired access token in the store
- **THEN** the tool reports the token is present and valid and the flow state is `authenticated`

#### Scenario: Report expired state

- **WHEN** the `mcp` tool is invoked with `action: "status"` and a `server` name whose access token has expired
- **THEN** the tool reports the token is present but not valid and the flow state is `expired`

#### Scenario: Report no-token state

- **WHEN** the `mcp` tool is invoked with `action: "status"` and a `server` name with no token entry in the store
- **THEN** the tool reports no token is present and the flow state is `no-token`

#### Scenario: status requires a server

- **WHEN** the `mcp` tool is invoked with `action: "status"` and no `server` name
- **THEN** the tool rejects the invocation with a validation error
