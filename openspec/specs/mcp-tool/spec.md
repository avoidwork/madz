# mcp-tool Specification

## Purpose

Lets users inspect the configured MCP servers and the tools they expose on demand, so MCP service configuration and runtime-discovered tools are discoverable without manual inspection of config and adapter internals.

## Requirements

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

The system SHALL provide an `mcp` tool `action: "tokens"` that, for a single named server, reads the persisted token store keyed by server name and reports whether a token entry exists, whether the access token is present and valid, the access token value, whether a refresh token is present, and the SDK `expires_in` when available. Validity SHALL be derived from the presence of an access token; the tool SHALL NOT report madz-invented `expires_at`/`issued_at` fields or an `expired` validity state.

#### Scenario: Valid token present

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and a `server` name that has a valid access token in the token store
- **THEN** the tool reports the token entry exists, the access token is present and valid, the access token value, refresh-token presence, and the SDK `expires_in` when available

#### Scenario: No token in store

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and a `server` name that has no token entry in the token store
- **THEN** the tool reports no token entry exists without error

#### Scenario: Expired token

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and a `server` name whose stored access token has an `expires_in` that has elapsed
- **THEN** the tool reports the token entry exists and the access token is present and valid, since validity is derived from access token presence rather than age

#### Scenario: Missing server entry

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and a `server` name that matches no entry in the token store
- **THEN** the tool reports no token entry exists without error

#### Scenario: Malformed token store

- **WHEN** the `mcp` tool is invoked with `action: "tokens"` and the token store file is missing or malformed
- **THEN** the tool returns a graceful result reporting no valid token without throwing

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

The system SHALL provide an `mcp` tool `action: "auth"` that, for a single named server, orchestrates the OAuth lifecycle by running the SDK `auth()` flow and persisting the resulting tokens. The action SHALL reuse the provider's `redirectToAuthorization` and `saveTokens` primitives rather than reimplementing them, and SHALL NOT perform a madz-side token refresh; the SDK handles the OAuth lifecycle. When the server has no URL to run the OAuth flow from, the action SHALL return a graceful error result rather than throwing. The action SHALL accept an optional authorization `code` and, when supplied, exchange it for tokens to complete the browser flow, stopping the callback server so the flow is no longer reported as pending. When no `code` is supplied, the action SHALL read the captured authorization code from the callback response store and, when a captured code is present, exchange it for tokens to complete the browser flow, stopping the callback server on success. The action SHALL instruct the user to open the authorization URL in the browser only, without requiring the user to paste the callback URL back.

#### Scenario: Refresh an expired token

- **WHEN** the `mcp` tool is invoked with `action: "auth"` and a `server` name whose stored access token is expired and has a refresh token
- **THEN** the tool relies on the SDK to refresh the token on a 401 rather than performing a madz-side refresh

#### Scenario: Run the flow when no valid token exists

- **WHEN** the `mcp` tool is invoked with `action: "auth"` and a `server` name with no valid token in the store
- **THEN** the tool runs the browser/device flow via the provider and persists the resulting tokens

#### Scenario: No flow when a valid token exists

- **WHEN** the `mcp` tool is invoked with `action: "auth"` and a `server` name with a valid access token in the store
- **THEN** the tool does not run the flow and reports the existing token as valid

#### Scenario: auth requires a server

- **WHEN** the `mcp` tool is invoked with `action: "auth"` and no `server` name
- **THEN** the tool rejects the invocation with a validation error

#### Scenario: Graceful error when the server has no URL

- **WHEN** the `mcp` tool is invoked with `action: "auth"` and a `server` name whose provider has no URL to run the OAuth flow from
- **THEN** the tool returns a graceful error result with `status: "error"` and a descriptive message rather than throwing

#### Scenario: Exchange a supplied authorization code

- **WHEN** the `mcp` tool is invoked with `action: "auth"`, a `server` name, and an authorization `code` captured from the browser callback
- **THEN** the tool exchanges the code for tokens via the provider, stops the callback server so the flow is no longer pending, and reports `status: "authenticated"`

#### Scenario: Failed code exchange

- **WHEN** the `mcp` tool is invoked with `action: "auth"`, a `server` name, and an authorization `code` that cannot be exchanged for tokens
- **THEN** the tool reports `status: "authorization-required"` without throwing

#### Scenario: Exchanges a captured callback code from the response store

- **WHEN** a browser flow is pending and the callback server has captured an authorization code in the response store
- **THEN** the action reads the captured code from the response store and exchanges it for tokens via the SDK `auth` with `authorizationCode`
- **AND** the action stops the callback server and reports `authenticated` on success

#### Scenario: Does not require the user to paste the callback URL back

- **WHEN** a browser flow is pending or the SDK `auth` returns a redirect
- **THEN** the action instructs the user to open the authorization URL in the browser only
- **AND** the action does not instruct the user to paste the callback URL back

#### Scenario: Handles an absent captured code gracefully

- **WHEN** no captured code is present in the response store
- **THEN** the action returns the authorization-required result with the authorization URL surfaced, without throwing

### Requirement: Derive auth state from the token store

The system SHALL provide an `mcp` tool `action: "status"` that, for a single named server, derives and reports auth state from the token store, reusing the `tokens` logic, including whether a token entry exists, whether the access token is valid, and the resulting flow state. The flow state SHALL be derived without the madz-invented expiry adjustment; a token entry with a present access token SHALL report `authenticated`.

#### Scenario: Report authenticated state

- **WHEN** the `mcp` tool is invoked with `action: "status"` and a `server` name with a valid access token in the store
- **THEN** the tool reports the token is present and valid and the flow state is `authenticated`

#### Scenario: Report expired state

- **WHEN** the `mcp` tool is invoked with `action: "status"` and a `server` name whose stored access token has an `expires_in` that has elapsed
- **THEN** the tool reports the token is present and valid and the flow state is `authenticated`, since validity is derived from access token presence rather than age

#### Scenario: Report no-token state

- **WHEN** the `mcp` tool is invoked with `action: "status"` and a `server` name with no token entry in the store
- **THEN** the tool reports no token is present and the flow state is `no-token`

#### Scenario: status requires a server

- **WHEN** the `mcp` tool is invoked with `action: "status"` and no `server` name
- **THEN** the tool rejects the invocation with a validation error
