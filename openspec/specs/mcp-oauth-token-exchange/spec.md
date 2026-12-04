# mcp-oauth-token-exchange Specification

## Purpose

Ensures the authorization code captured by the MCP OAuth2 browser-flow callback server is reliably transmitted to the token endpoint, including the fallback to the `authorizationCode` passed to the SDK `auth` when no code is available in the response store.

## Requirements

### Requirement: Captured authorization code is transmitted to the token endpoint

The system SHALL transmit the authorization code captured by the callback server to the token endpoint during the authorization-code exchange, so the token endpoint never receives an empty `code` parameter.

#### Scenario: Captured code is sent in the token request

- **WHEN** the callback server captures a valid authorization code during a browser flow
- **THEN** the token request body contains that non-empty `code` value

#### Scenario: Code is stored on the provider instance

- **WHEN** the callback server captures a valid authorization code
- **THEN** the code is stored on the provider instance so the token exchange can read it directly

### Requirement: Fallback to passed authorization code when no code is available

The system SHALL fall back to the `authorizationCode` passed to the SDK `auth` when no captured code is available in the response store, rather than sending an empty `code` parameter.

#### Scenario: Empty store entry falls back to passed code

- **WHEN** the response store entry is empty or cleared and an `authorizationCode` is passed to the SDK `auth`
- **THEN** the token request uses the passed `authorizationCode` instead of an empty `code`

#### Scenario: No code available returns undefined

- **WHEN** no authorization code is available on the provider instance or in the response store
- **THEN** the token request preparation returns `undefined` so the SDK uses the passed `authorizationCode`

### Requirement: Per-flow code state is cleared on stop

The system SHALL clear the provider-instance authorization code when the callback server is stopped, so no stale code leaks into a subsequent flow.

#### Scenario: Code cleared when callback server stops

- **WHEN** the callback server is stopped after the flow completes or is cancelled
- **THEN** the provider-instance authorization code is cleared along with the response store entry
