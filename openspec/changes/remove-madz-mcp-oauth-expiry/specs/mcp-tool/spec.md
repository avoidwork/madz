# Spec Delta

## MODIFIED Requirements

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
