# Spec: sandbox-providers

## Purpose

Defines the sandbox provider interface, configuration shape, registry semantics, and validation rules for selecting and initializing execution backends.

## ADDED Requirements

### Requirement: Provider Configuration Section
The system SHALL accept an optional `sandbox.providers` configuration section with a `default` string (provider name, default `"local"`) and per-provider credential objects. When absent, the system SHALL use `local` as the default provider.

#### Scenario: No providers configured
- **WHEN** `sandbox.providers` is absent
- **THEN** the system uses the `local` provider and behavior is unchanged

#### Scenario: Default provider specified
- **WHEN** `sandbox.providers.default` is `"local"`
- **THEN** the local provider is selected

### Requirement: Provider Interface
Each provider SHALL implement four operations: `exec(command, options)`, `read(path)`, `write(path, content)`, and `destroy()`. The interface SHALL be enforced at construction — a provider missing any method is rejected.

#### Scenario: Valid provider passes interface check
- **WHEN** a provider object implements all four methods
- **THEN** it is accepted by the registry

#### Scenario: Incomplete provider rejected
- **WHEN** a provider object is missing `exec` or `destroy`
- **THEN** the registry throws at construction

### Requirement: Provider Registry
The system SHALL maintain a registry of known providers. Registering a provider with a duplicate name SHALL throw. The registry SHALL expose `get(name)` returning the provider instance or null.

#### Scenario: Duplicate registration rejected
- **WHEN** two providers are registered with the same name
- **THEN** the second registration throws

#### Scenario: Unknown provider name at startup
- **WHEN** `sandbox.providers.default` names a provider not in the registry
- **THEN** startup fails with a clear error

### Requirement: No Silent Fallback
A provider that is configured but fails to initialize SHALL NOT fall back to local execution. The failure SHALL surface as a startup error.

#### Scenario: Unreachable provider fails loudly
- **WHEN** a cloud provider is configured but its SDK cannot connect
- **THEN** the run fails with an error naming the provider; no local fallback occurs

### Requirement: Credential Hygiene
Provider credentials SHALL NOT be logged or included in error messages. Error messages SHALL name the provider but not disclose secrets.

#### Scenario: Error does not leak credentials
- **WHEN** a provider initialization fails
- **THEN** the error message contains the provider name but no API keys or tokens