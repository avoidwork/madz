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

The contract SHALL be transport-agnostic: the same command schemas and event schema SHALL be usable in-process (TUI) and over a network transport (web, desktop) without modification.

#### Scenario: Same contract over two transports

- **WHEN** two frontends on different transports send the same command
- **THEN** both receive validation and event semantics identical to the in-process frontend
