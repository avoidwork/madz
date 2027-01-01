# agent-protocol-auth Specification

## Purpose

Provides Bearer-token authentication for the Agent Protocol server: a static API key or HS256 JWT supplied via environment variables, with credential-safe failure behavior and a safe default when no auth is configured.

## Requirements

### Requirement: Bearer token authentication

The system SHALL require a valid `Authorization: Bearer <token>` credential on all Agent Protocol endpoints except the liveness endpoint when authentication is configured, accepting either a static API key from `MADZ_AGENT_PROTOCOL_API_KEY` or an HS256 JWT verified with `MADZ_AGENT_PROTOCOL_JWT_SECRET`.

#### Scenario: Valid API key

- **WHEN** a client sends a request with `Authorization: Bearer <api-key>` matching the configured key
- **THEN** the request is processed normally

#### Scenario: Invalid API key

- **WHEN** a client sends a request with a bearer token that matches neither the configured API key nor a valid JWT
- **THEN** the server responds 401 without processing the request

#### Scenario: Valid JWT

- **WHEN** a client sends a request with a bearer token that is a valid HS256 JWT signed with the configured secret
- **THEN** the request is processed normally

#### Scenario: Expired JWT

- **WHEN** a client sends a request with an expired JWT
- **THEN** the server responds 401

### Requirement: Credential-safe failures

The system SHALL NOT include credentials, tokens, or stack traces in authentication error responses or log output, and SHALL compare API keys without leaking match information through timing.

#### Scenario: Unauthorized response body

- **WHEN** a request fails authentication
- **THEN** the 401 response body contains only a generic unauthorized message

### Requirement: Unconfigured auth default

When neither an API key nor a JWT secret is configured, the system SHALL allow unauthenticated requests, log a warning at startup, and rely on the default loopback bind to limit exposure.

#### Scenario: No auth configured

- **WHEN** the server starts with no auth environment variables set
- **THEN** the server logs a warning and processes requests without authentication
