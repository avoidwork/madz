# Spec Delta

## MODIFIED Requirements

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
