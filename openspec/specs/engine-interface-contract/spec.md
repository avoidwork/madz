# engine-interface-contract Specification

## Purpose

Defines the frontend-facing interface contract: Zod-validated commands a frontend may send to the engine, and the canonical stream event schema the engine emits — the stable boundary every frontend (TUI, web UI, desktop app) consumes.

## Requirements

### Requirement: Command schemas

The system SHALL define Zod schemas for every frontend command: send message, resume interrupt, abort, switch provider, list sessions, and get context. Commands crossing any boundary SHALL be validated against these schemas before reaching the engine, failing closed on invalid input.

#### Scenario: Valid command

- **WHEN** a frontend sends a command matching a schema
- **THEN** the command is accepted and routed to the engine

#### Scenario: Invalid command

- **WHEN** a frontend sends a command that fails schema validation
- **THEN** the command is rejected with a structured error and never reaches the engine

### Requirement: Canonical event schema

The system SHALL define a canonical stream event schema covering the event types the engine emits: message, reasoning, tool, clarify, subagent, and loop-detection events. Every frontend SHALL receive events in this schema regardless of transport.

#### Scenario: Event emission

- **WHEN** the engine emits a stream event during a turn
- **THEN** the event conforms to the canonical schema with its type and payload fields

#### Scenario: Unknown event type

- **WHEN** the engine encounters an event type outside the schema
- **THEN** the event is handled per the schema's fallback rule and logged, never silently dropped without a trace

### Requirement: Transport independence

The contract SHALL govern the remote transport boundary: Zod-validated commands and the canonical stream event schema are the interface remote frontends (web UI, desktop app, anything connecting over the network transport) consume, and the same schemas SHALL be usable over any network transport without modification. In-process frontends (the terminal UI, CLI modes) SHALL instead consume the engine capability object returned by the engine factory, which is the stable in-process API: its turn-lifecycle methods and introspection bindings are versioned and documented as such, and in-process frontends SHALL NOT be required to serialize their calls through the contract's command schemas.

#### Scenario: Same contract over two transports

- **WHEN** two remote frontends on different network transports send the same command
- **THEN** both receive validation and event semantics identical to each other

#### Scenario: In-process frontend consumes the capability object

- **WHEN** an in-process frontend drives a conversation turn
- **THEN** it calls the engine capability object's methods directly, without Zod command validation, and receives stream events through the registered callback

#### Scenario: Remote frontend is rejected on invalid command

- **WHEN** a remote frontend sends a command that fails schema validation
- **THEN** the command is rejected with a structured error and never reaches the engine
