# agent-protocol-auth Specification

## Purpose

Provides Bearer-token authentication for the Agent Protocol server: a static API key or HS256 JWT supplied via environment variables, with credential-safe failure behavior and a safe default when no auth is configured.

## Requirements

### Requirement: Bearer token authentication

The system SHALL require a valid `Authorization: Bearer <token>` credential on all Agent Protocol endpoints except the liveness endpoint when authentication is configured, accepting either a multi-user API key from `webRelay.agentProtocol.auth.apiKeys` or an HS256 JWT verified with `webRelay.agentProtocol.auth.jwtSecret`. On success the system SHALL resolve a user identity consisting of a user id and a role, and SHALL reject tokens that authenticate but yield no resolvable identity.

#### Scenario: Valid API key

- **WHEN** a client sends a request with `Authorization: Bearer <secret>` matching a configured API-key entry
- **THEN** the request is processed normally and the identity resolves to that entry's user id

#### Scenario: Invalid API key

- **WHEN** a client sends a request with a bearer token that matches neither a configured API-key entry nor a valid JWT
- **THEN** the server responds 401 without processing the request

#### Scenario: Valid JWT

- **WHEN** a client sends a request with a bearer token that is a valid HS256 JWT signed with the configured secret and carries a `sub` (or `user_id`) claim
- **THEN** the request is processed normally and the identity resolves to that claim's user id

#### Scenario: Expired JWT

- **WHEN** a client sends a request with an expired JWT
- **THEN** the server responds 401

#### Scenario: JWT without an identity claim

- **WHEN** a client sends a request with a validly signed JWT that carries neither a `sub` nor a `user_id` claim
- **THEN** the server responds 401

#### Scenario: API key comparison is timing-safe

- **WHEN** a client sends bearer tokens that match configured API-key entries at different positions in `webRelay.agentProtocol.auth.apiKeys`
- **THEN** every entry is compared before the result is decided, so response timing does not reveal the matching entry's position

### Requirement: Credential-safe failures

The system SHALL NOT include credentials, tokens, or stack traces in authentication error responses or log output, and SHALL compare API keys without leaking match information through timing.

#### Scenario: Unauthorized response body

- **WHEN** a request fails authentication
- **THEN** the 401 response body contains only a generic unauthorized message

### Requirement: Unconfigured auth default

When neither an API key nor a JWT secret is configured, the system SHALL allow unauthenticated requests, log a warning at startup, rely on the default loopback bind to limit exposure, and resolve the request identity as a null user id with the admin role so single-user behavior is unchanged.

#### Scenario: No auth configured

- **WHEN** the server starts with no auth environment variables set
- **THEN** the server logs a warning and processes requests without authentication

#### Scenario: Identity in unconfigured mode

- **WHEN** a request is processed while no authentication is configured
- **THEN** the resolved identity has a null user id and the admin role

### Requirement: JWT role claim

When a JWT authenticates successfully, the system SHALL resolve the user's role from the token's `role` claim, defaulting to `member` when the claim is absent, and SHALL accept only the roles `admin`, `member`, and `viewer`.

#### Scenario: Role claim present

- **WHEN** a valid JWT carries `role: "viewer"`
- **THEN** the resolved identity has role `viewer`

#### Scenario: Role claim absent

- **WHEN** a valid JWT carries no `role` claim
- **THEN** the resolved identity has role `member`

#### Scenario: Unknown role claim

- **WHEN** a valid JWT carries a `role` value outside `admin`, `member`, and `viewer`
- **THEN** the server responds 401

### Requirement: Multi-user API key roles

Each API-key entry SHALL optionally carry a role, and entries without an explicit role SHALL resolve to the `member` role.

#### Scenario: API key with role

- **WHEN** an API-key entry is declared with role `admin` and its secret authenticates a request
- **THEN** the resolved identity has that user id and role `admin`

#### Scenario: API key without role

- **WHEN** an API-key entry is declared without a role and its secret authenticates a request
- **THEN** the resolved identity has role `member`
