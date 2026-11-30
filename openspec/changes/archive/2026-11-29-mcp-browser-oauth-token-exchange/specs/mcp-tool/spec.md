# Spec Delta

## MODIFIED Requirements

### Requirement: Orchestrate the OAuth lifecycle for a server

The system SHALL provide an `mcp` tool `action: "auth"` that, for a single named server, orchestrates the OAuth lifecycle by checking the token store, refreshing an expired token, running the browser/device flow only when needed, and persisting the resulting tokens. The action SHALL reuse the provider's existing `refreshTokens`, `redirectToAuthorization`, and `saveTokens` primitives rather than reimplementing them. When the server has no URL to run the OAuth flow from, the action SHALL return a graceful error result rather than throwing. The action SHALL accept an optional authorization `code` and, when supplied, exchange it for tokens to complete the browser flow, stopping the callback server so the flow is no longer reported as pending.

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

#### Scenario: Graceful error when the server has no URL

- **WHEN** the `mcp` tool is invoked with `action: "auth"` and a `server` name whose provider has no URL to run the OAuth flow from
- **THEN** the tool returns a graceful error result with `status: "error"` and a descriptive message rather than throwing

#### Scenario: Exchange a supplied authorization code

- **WHEN** the `mcp` tool is invoked with `action: "auth"`, a `server` name, and an authorization `code` captured from the browser callback
- **THEN** the tool exchanges the code for tokens via the provider, stops the callback server so the flow is no longer pending, and reports `status: "authenticated"`

#### Scenario: Failed code exchange

- **WHEN** the `mcp` tool is invoked with `action: "auth"`, a `server` name, and an authorization `code` that cannot be exchanged for tokens
- **THEN** the tool reports `status: "authorization-required"` without throwing
