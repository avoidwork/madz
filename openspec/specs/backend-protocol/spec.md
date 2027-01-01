# Spec: backend-protocol

## Purpose

Defines the backend protocol interface, registry semantics, validation rules, and error behavior for the plugin system.

## ADDED Requirements

### Requirement: Backend Protocol Schema
The system SHALL define a backend protocol as a Zod schema declaring the interface a backend factory must return. The protocol SHALL require at minimum: `name` (string), `type` (string), and `create(config)` (function).

#### Scenario: Conforming backend passes validation
- **WHEN** a factory returns an object satisfying the protocol schema
- **THEN** it is accepted by the registry

#### Scenario: Non-conforming backend rejected
- **WHEN** a factory returns an object missing a required protocol field
- **THEN** registration throws with the failing field named

### Requirement: Backend Registry
The system SHALL maintain a registry of backends keyed by name. `registerBackend(name, factory)` validates and stores. `getBackend(name)` returns the factory or null.

#### Scenario: Valid registration
- **WHEN** a conforming factory is registered with a unique name
- **THEN** `getBackend(name)` returns the factory

#### Scenario: Duplicate name rejected
- **WHEN** two backends are registered with the same name
- **THEN** the second registration throws

### Requirement: Factory Invocation Error Handling
A backend factory that throws during invocation SHALL surface as a startup error, not a deferred crash.

#### Scenario: Factory throws at registration
- **WHEN** a factory throws during the validation call
- **THEN** the error propagates with the backend name

### Requirement: Name Validation
Backend names SHALL be validated: only alphanumeric characters, hyphens, and underscores. A name containing path separators or module identifiers is rejected.

#### Scenario: Invalid name rejected
- **WHEN** a backend is registered with name `"../../evil"`
- **THEN** registration throws

### Requirement: Unknown Backend in Config
A config referencing a backend name not in the registry SHALL be a startup error naming the backend.

#### Scenario: Unknown backend fails loudly
- **WHEN** config references backend `"my-backend"` which is not registered
- **THEN** startup fails with an error naming "my-backend"