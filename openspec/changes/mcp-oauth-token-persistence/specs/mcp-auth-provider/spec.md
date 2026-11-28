# Spec Delta

## ADDED Requirements

### Requirement: OAuth tokens persist across restarts

The system SHALL persist acquired OAuth tokens for the MCP OAuth client provider to a token store on disk, and SHALL load them on startup so previously acquired tokens are reused across restarts instead of requiring fresh authorization.

#### Scenario: Tokens are written to disk on save

- **WHEN** the provider stores new OAuth tokens via `saveTokens()`
- **THEN** the tokens are written to the token store on disk

#### Scenario: Tokens are loaded on startup

- **WHEN** a new provider instance is constructed and a token store file exists
- **THEN** the provider loads the persisted tokens and exposes them via `tokens()`

#### Scenario: Missing token file is handled gracefully

- **WHEN** a new provider instance is constructed and no token store file exists
- **THEN** the provider starts with no tokens and does not throw

#### Scenario: Corrupt token file is handled gracefully

- **WHEN** a new provider instance is constructed and the token store file contains invalid JSON
- **THEN** the provider starts with no tokens and does not throw

### Requirement: OAuth tokens are persisted on authorization

The system SHALL persist OAuth tokens obtained during authorization, so tokens acquired through either the browser flow or the non-interactive flow are written to the token store.

#### Scenario: Browser flow tokens are persisted

- **WHEN** the provider completes the browser authorization flow and obtains tokens
- **THEN** the tokens are written to the token store on disk

#### Scenario: Non-interactive flow tokens are persisted

- **WHEN** the provider completes the non-interactive authorization flow and obtains tokens
- **THEN** the tokens are written to the token store on disk

### Requirement: Refresh token rotation is persisted

The system SHALL use a persisted `refresh_token` to obtain a new access token when the current access token expires, and SHALL persist the rotated tokens back to the token store.

#### Scenario: Expired access token is refreshed

- **WHEN** the provider has an expired access token and a valid `refresh_token`
- **THEN** the provider obtains a new access token and persists the rotated tokens to the token store

#### Scenario: No refresh token present

- **WHEN** the provider has an expired access token and no `refresh_token`
- **THEN** the provider does not attempt a refresh and reports that authorization is required

### Requirement: Token store is treated as a secret

The system SHALL never log or expose the stored tokens, and SHALL rely on the token store directory being gitignored so credentials are not committed.

#### Scenario: Token store is not committed

- **WHEN** the provider writes the token store file
- **THEN** the file is written to the token store directory, which is gitignored so the credentials are never committed
