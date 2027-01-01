# persistent-store-memory Specification

## Purpose

Defines cross-session persistent memory for the orchestrator agent: the `agent.memory` configuration contract, a durable store that survives process restarts, and a `/memories/` filesystem route that exposes the store to the agent with configurable namespace isolation.

## Requirements

### Requirement: Agent memory configuration section

The system SHALL provide an `agent.memory` configuration section with four fields: `enabled` (boolean, default `true`), `namespace` (enum of `"thread"`, `"assistant"`, `"static"`, default `"thread"`), `storePath` (optional string), and `readOnlyNamespaces` (record of string to `{ readOnly: boolean }`, default `{}`). The section SHALL be validated by the config schema and flow through `loadConfig()` so `config.agent.memory` is always present with defaults applied. Values SHALL be overridable via environment variables using the schema-driven env mapping.

#### Scenario: Defaults are applied when the section is absent

- **WHEN** the config is loaded with no `agent.memory` section
- **THEN** `config.agent.memory` equals `{ enabled: true, namespace: "thread", readOnlyNamespaces: {} }` (with `storePath` unset)

#### Scenario: Invalid namespace is rejected

- **WHEN** the config is loaded with `agent.memory.namespace` set to a value outside the enum
- **THEN** config validation fails with a schema error

#### Scenario: Environment variable override

- **WHEN** `AGENT_MEMORY_ENABLED=false` is set in the environment
- **THEN** the loaded config reports `agent.memory.enabled === false`

#### Scenario: Configuration with read-only namespaces

- **WHEN** `agent.memory.readOnlyNamespaces` is set to `{ "shared": { "readOnly": true } }`
- **THEN** the resolved config SHALL include the read-only namespace configuration

#### Scenario: Default configuration

- **WHEN** `agent.memory.readOnlyNamespaces` is not specified
- **THEN** the resolved config SHALL default to an empty object `{}`

### Requirement: Persistent store factory

The system SHALL provide a store factory that returns a durable LangGraph store instance when `agent.memory.enabled` is true, and `null` when it is false. The durable store SHALL persist items to a JSON file at the configured `storePath` (defaulting to a path under the application's memory directory), SHALL hydrate previously persisted items at construction, and SHALL write changes durably (atomic replace) after each mutation. The store directory SHALL be created if missing.

#### Scenario: Disabled memory returns null

- **WHEN** the factory is called with `agent.memory.enabled === false`
- **THEN** it returns `null`

#### Scenario: Enabled memory returns a durable store

- **WHEN** the factory is called with `agent.memory.enabled === true`
- **THEN** it returns a store instance that accepts `put`/`get`/`search` operations

#### Scenario: Items survive process restart

- **WHEN** an item is written to the store, the store is discarded, and a new store is constructed from the same `storePath`
- **THEN** the item is retrievable from the new store

#### Scenario: Store directory is created when missing

- **WHEN** the factory is called with a `storePath` whose parent directory does not exist
- **THEN** the directory is created and the store is usable

### Requirement: Memories route on the composite backend

When persistent memory is enabled, the orchestrator's composite backend SHALL expose a `/memories/` route that resolves to a store-backed filesystem backend. When persistent memory is disabled, the route SHALL be absent and backend behavior SHALL be identical to the pre-change behavior.

#### Scenario: Route resolves when enabled

- **WHEN** the orchestrator is constructed with `agent.memory.enabled === true`
- **THEN** the composite backend resolves paths under `/memories/` to the store-backed backend

#### Scenario: Route absent when disabled

- **WHEN** the orchestrator is constructed with `agent.memory.enabled === false`
- **THEN** the composite backend has no `/memories/` route and behaves as before

### Requirement: Namespace strategies for the memories route

The store-backed backend on the `/memories/` route SHALL derive its storage namespace from the configured namespace strategy: `"thread"` isolates items per conversation thread, `"assistant"` isolates per assistant identity, and `"static"` shares items across all sessions.

#### Scenario: Thread namespace isolation

- **WHEN** the namespace strategy is `"thread"` and two operations run under different thread identifiers
- **THEN** items written under one thread are not visible under the other

#### Scenario: Static namespace sharing

- **WHEN** the namespace strategy is `"static"` and two operations run under different thread identifiers
- **THEN** items written under one thread are visible under the other

### Requirement: Orchestrator store uses the persistent store

When persistent memory is enabled, the orchestrator agent SHALL be constructed with the persistent store instance, and the same instance SHALL back the `/memories/` route. When disabled, the agent SHALL be constructed with an in-memory store exactly as before.

#### Scenario: Enabled orchestrator receives the persistent store

- **WHEN** the orchestrator is constructed with persistent memory enabled
- **THEN** the agent's store option is the persistent store instance (not a fresh in-memory store)

#### Scenario: Disabled orchestrator keeps in-memory behavior

- **WHEN** the orchestrator is constructed with persistent memory disabled
- **THEN** the agent's store option is an in-memory store and no store file is created
