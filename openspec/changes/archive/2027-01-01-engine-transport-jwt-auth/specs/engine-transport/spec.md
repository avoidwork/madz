# Spec Delta

## MODIFIED Requirements

### Requirement: Authentication

The transport SHALL authenticate clients using the project's existing auth modes (jwt, apikey) before accepting commands. Unauthenticated clients SHALL NOT reach the engine. Credentials SHALL be resolved from environment variables at connection time; no new secrets SHALL be introduced. When JWT auth is configured, the transport SHALL verify the presented Bearer token against a JWKS endpoint and SHALL enforce the audience and issuer claims.

#### Scenario: Authenticated client

- **WHEN** a client presents valid credentials for the configured auth mode
- **THEN** commands from that client are validated against the contract and routed to the engine

#### Scenario: Unauthenticated client

- **WHEN** a client presents no credentials or invalid ones
- **THEN** the connection is refused and no engine capability is exposed

#### Scenario: Valid JWT accepted

- **WHEN** a client presents a Bearer token whose signature verifies against the configured JWKS endpoint and whose audience and issuer claims match the configured values
- **THEN** the connection is accepted and commands are routed to the engine

#### Scenario: JWT with mismatched audience rejected

- **WHEN** a client presents a Bearer token whose signature verifies but whose audience claim does not match the configured audience
- **THEN** the connection is refused and no engine capability is exposed

#### Scenario: JWT with mismatched issuer rejected

- **WHEN** a client presents a Bearer token whose signature verifies but whose issuer claim does not match the configured issuer
- **THEN** the connection is refused and no engine capability is exposed

#### Scenario: JWT with invalid signature rejected

- **WHEN** a client presents a Bearer token whose signature does not verify against the configured JWKS endpoint
- **THEN** the connection is refused and no engine capability is exposed
