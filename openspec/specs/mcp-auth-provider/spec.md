# mcp-auth-provider Specification

## Purpose

Provides a built-in OAuth client provider for MCP servers, backed by the maintained `@langchain/auth` SDK, so OAuth2-protected remote MCP servers can be configured without hand-writing a provider object.

## Requirements

### Requirement: Built-in OAuth client provider for MCP servers
The system SHALL ship a built-in OAuth client provider implementation for MCP servers that can be referenced from an `http`/`sse` MCP server config's `authProvider` field, so an OAuth2-protected remote MCP server can be configured without hand-writing a provider object in `config.yaml`. The provider SHALL support a browser-based authorization-code + PKCE flow with a callback server, and SHALL expose a `redirectUrl` for the callback URI so the SDK registers it and the authorization server redirects there.

#### Scenario: Provider is referenced from config
- **WHEN** an `http`/`sse` MCP server config's `authProvider` references the built-in provider with the required OAuth settings
- **THEN** the provider is constructed and used to authenticate the MCP server connection

#### Scenario: Provider uses the maintained OAuth SDK
- **WHEN** the built-in provider authenticates an MCP server
- **THEN** it delegates token acquisition to the `@langchain/auth` SDK rather than a hand-rolled OAuth implementation

#### Scenario: Provider exposes a callback redirect URL
- **WHEN** the provider is configured for the browser flow
- **THEN** its `redirectUrl` returns the callback URI so the SDK registers it and the authorization server redirects there

#### Scenario: Provider exchanges the authorization code
- **WHEN** the provider has a captured authorization code and code verifier
- **THEN** it exchanges the code for tokens via `prepareTokenRequest`

### Requirement: authProvider sub-fields are materializable from env vars
The system SHALL materialize `MCP_<SERVER>_AUTH_PROVIDER_<FIELD>` environment variables into the `mcp.<server>.authProvider.<field>` config path, so an OAuth2-protected MCP server's provider settings can be configured via environment variables.

#### Scenario: authProvider sub-fields materialize from env vars
- **WHEN** `MCP_<SERVER>_AUTH_PROVIDER_CLIENTID=...` and `MCP_<SERVER>_AUTH_PROVIDER_AUTHORIZATIONSERVER=...` are set
- **THEN** the config contains the corresponding `mcp.<server>.authProvider.<field>` values

#### Scenario: authProvider scopes array materializes from env vars
- **WHEN** `MCP_<SERVER>_AUTH_PROVIDER_SCOPES_0=app:mcp` and `MCP_<SERVER>_AUTH_PROVIDER_SCOPES_1=offline` are set
- **THEN** the config contains `mcp.<server>.authProvider.scopes` as an array of the materialized values

### Requirement: authProvider callback port and flow selection configurable
The system SHALL allow the callback port and flow selection for the MCP OAuth provider to be configured, and SHALL materialize the corresponding `MCP_<SERVER>_AUTH_PROVIDER_<FIELD>` environment variables into the `mcp.<server>.authProvider.<field>` config path.

#### Scenario: Callback port configurable
- **WHEN** the callback port is configured on the MCP server's `authProvider`
- **THEN** the provider uses that port for the callback server

#### Scenario: Callback port materializes from env var
- **WHEN** `MCP_<SERVER>_AUTH_PROVIDER_CALLBACK_PORT=...` is set
- **THEN** the config contains the corresponding `mcp.<server>.authProvider.callbackPort` value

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

### Requirement: OAuth tokens are persisted on authorization

The system SHALL persist OAuth tokens obtained during authorization, so tokens acquired through either the browser flow or the non-interactive flow are written to the token store.

#### Scenario: Browser flow tokens are persisted

- **WHEN** the provider completes the browser authorization flow and obtains tokens
- **THEN** the tokens are written to the token store on disk

#### Scenario: Non-interactive flow tokens are persisted

- **WHEN** the provider completes the non-interactive authorization flow and obtains tokens
- **THEN** the tokens are written to the token store on disk

### Requirement: Refresh token rotation is persisted

The system SHALL use a persisted `refresh_token` to obtain a new access token when the current access token expires, and SHALL persist the rotated tokens back to the token store. The refresh request SHALL negotiate the client authentication method consistently with the SDK, preferring `client_secret_basic` (HTTP Basic) when the server requires it, and SHALL fall back to `client_secret_post` or `none` as appropriate.

#### Scenario: Expired access token is refreshed

- **WHEN** the provider has an expired access token and a valid `refresh_token`
- **THEN** the provider obtains a new access token and persists the rotated tokens to the token store

#### Scenario: No refresh token present

- **WHEN** the provider has an expired access token and no `refresh_token`
- **THEN** the provider does not attempt a refresh and reports that authorization is required

#### Scenario: Refresh with client_secret_basic

- **WHEN** the access token has expired, a `refresh_token` is present, and the server requires `client_secret_basic`
- **THEN** the refresh request sends `client_id`/`client_secret` as an `Authorization: Basic` header and does not send `client_secret` in the body

#### Scenario: Refresh with client_secret_post

- **WHEN** the access token has expired, a `refresh_token` is present, and the server requires `client_secret_post`
- **THEN** the refresh request sends `client_id`/`client_secret` in the request body

#### Scenario: Refresh with a public client

- **WHEN** the access token has expired, a `refresh_token` is present, and no client secret is configured
- **THEN** the refresh request sends only `client_id` in the body and no `Authorization` header

#### Scenario: Refresh failure degrades gracefully

- **WHEN** the refresh request returns a non-OK response
- **THEN** the provider returns `false` and does not persist new tokens

### Requirement: Token store is treated as a secret

The system SHALL never log or expose the stored tokens, and SHALL rely on the token store directory being gitignored so credentials are not committed.

#### Scenario: Token store is not committed

- **WHEN** the provider writes the token store file
- **THEN** the file is written to the token store directory, which is gitignored so the credentials are never committed
