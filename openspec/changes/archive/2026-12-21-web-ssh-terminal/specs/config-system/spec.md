# Spec Delta

## ADDED Requirements

### Requirement: Web config section
The system SHALL include a `web` section at the top level of the config schema, with fields for enabled, host, port, mode, remote host/port/username, allowedOrigins, maxSessions, and idleTimeoutMs, and SHALL surface it in `config.yaml`.

#### Scenario: Web config validated
- **WHEN** the config is loaded with a `web` section
- **THEN** the system validates it against the `web` Zod schema and applies the configured defaults

#### Scenario: Web config defaults applied
- **WHEN** the config is loaded without a `web` section
- **THEN** the system applies the default `web` values (enabled false, host 0.0.0.0, port 3000, mode local, allowedOrigins http://localhost:3000)
