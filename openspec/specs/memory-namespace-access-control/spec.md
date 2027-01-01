# memory-namespace-access-control Specification

## Purpose

Enforces read-only access control on memory namespaces, preventing write operations to configured read-only namespaces while allowing unrestricted read access. This prevents prompt-injection propagation through shared memory.

## Requirements

### Requirement: Read-only namespace configuration

The system SHALL accept a `readOnlyNamespaces` configuration field in `agent.memory` that maps namespace prefix strings to `{ readOnly: boolean }` objects. The default SHALL be an empty object, meaning all namespaces are writable.

#### Scenario: Default configuration allows all writes
- **WHEN** `readOnlyNamespaces` is not configured or is an empty object
- **THEN** all memory namespaces SHALL be writable

#### Scenario: Namespace marked read-only
- **WHEN** `readOnlyNamespaces` contains `{ "shared": { "readOnly": true } }`
- **THEN** the "shared" namespace prefix SHALL be marked as read-only

### Requirement: Write rejection on read-only namespaces

The system SHALL reject mutation operations (put, batch with value) targeting a read-only namespace with a descriptive error message.

#### Scenario: Write to read-only namespace is rejected
- **WHEN** a write operation targets a namespace matching a read-only prefix
- **THEN** the operation SHALL be rejected with an error indicating the namespace is read-only

#### Scenario: Error message guides agent
- **WHEN** a write is rejected due to read-only enforcement
- **THEN** the error message SHALL indicate the agent should write to its own namespace instead

### Requirement: Read access unrestricted on read-only namespaces

The system SHALL allow all read operations (search, get, listNamespaces) on read-only namespaces without restriction.

#### Scenario: Read from read-only namespace succeeds
- **WHEN** a read operation targets a namespace matching a read-only prefix
- **THEN** the operation SHALL succeed and return the requested data

### Requirement: Namespace prefix matching

The system SHALL match namespaces by prefix: a configured key matches any namespace whose first segment equals the key.

#### Scenario: Sub-namespace inherits read-only
- **WHEN** `readOnlyNamespaces` has key `"memories"` and a write targets namespace `["memories", "thread-1"]`
- **THEN** the write SHALL be rejected because the namespace starts with the read-only prefix

#### Scenario: Non-matching namespace is writable
- **WHEN** `readOnlyNamespaces` has key `"shared"` and a write targets namespace `["memories", "thread-1"]`
- **THEN** the write SHALL succeed because the namespace does not match the read-only prefix
