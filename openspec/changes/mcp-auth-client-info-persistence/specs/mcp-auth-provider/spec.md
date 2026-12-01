# Spec Delta

## MODIFIED Requirements

### Requirement: OAuth tokens persist across restarts

The system SHALL persist acquired OAuth tokens for the MCP OAuth client provider to a token store on disk, and SHALL load them on startup so previously acquired tokens are reused across restarts instead of requiring fresh authorization. The system SHALL also persist registered client information (including the dynamically registered client_id) to the same token store keyed by server name, and SHALL load it back on startup so the registered client_id survives restarts and is not re-registered on every fresh process.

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

#### Scenario: Client information is written to disk on save

- **WHEN** the provider saves registered client information via `saveClientInformation()`
- **THEN** the client information is written to the token store on disk, keyed by server name

#### Scenario: Client information is loaded on startup

- **WHEN** a new provider instance is constructed and the token store contains client information for the server name
- **THEN** the provider loads the persisted client information and exposes it via `clientInformation()`

#### Scenario: Client information survives a restart

- **WHEN** the provider saves client information and a fresh provider instance is constructed for the same server name
- **THEN** `clientInformation()` returns the persisted client information so the SDK reuses the registered client_id instead of re-registering
