# Spec Delta

## MODIFIED Requirements

### Requirement: Orchestrate the OAuth lifecycle for a server
The system SHALL provide an `mcp` tool `action: "auth"` that, for a single named server, orchestrates the OAuth lifecycle by checking the token store, refreshing an expired token, running the browser/device flow only when needed, and persisting the resulting tokens. The action SHALL reuse the provider's existing `refreshTokens`, `redirectToAuthorization`, and `saveTokens` primitives rather than reimplementing them. When the server has no URL to run the OAuth flow from, the action SHALL return a graceful error result rather than throwing. The action SHALL accept an optional authorization `code` and, when supplied, exchange it for tokens to complete the browser flow, stopping the callback server so the flow is no longer reported as pending. When no `code` is supplied, the action SHALL read the captured authorization code from the callback response store and, when a captured code is present, exchange it for tokens to complete the browser flow, stopping the callback server on success. The action SHALL instruct the user to open the authorization URL in the browser only, without requiring the user to paste the callback URL back.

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
