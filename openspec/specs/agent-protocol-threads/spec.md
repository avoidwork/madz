# agent-protocol-threads Specification

## Purpose

Manages Agent Protocol threads and the key-value store: thread CRUD and state read/write backed by the existing LangGraph checkpointer, plus process-local store item endpoints, so remote clients get durable conversation state.

## Requirements

### Requirement: Thread CRUD

The system SHALL support thread lifecycle over HTTP: `POST /threads` creates a thread with a generated id, `GET /threads/{id}` and `PATCH /threads/{id}` read and update thread metadata, and `DELETE /threads/{id}` removes the thread from the registry.

#### Scenario: Create thread

- **WHEN** a client posts to `/threads`
- **THEN** the server responds 200 with a thread object containing a generated `thread_id` and status

#### Scenario: Get unknown thread

- **WHEN** a client requests a thread id that does not exist
- **THEN** the server responds 404

#### Scenario: Delete thread

- **WHEN** a client deletes an existing thread
- **THEN** the thread is removed from the registry and subsequent reads return 404

### Requirement: Thread state persistence

The system SHALL persist thread state through the existing LangGraph checkpointer: `GET /threads/{id}/state` returns the latest checkpoint values for the thread, and `POST /threads/{id}/state` applies state updates to the thread.

#### Scenario: Read state after run

- **WHEN** a client reads the state of a thread that has completed a run
- **THEN** the response contains the latest checkpoint values for that thread

#### Scenario: Apply state update

- **WHEN** a client posts a state update to `/threads/{id}/state`
- **THEN** the update is persisted and visible on the next state read

#### Scenario: Missing checkpointer

- **WHEN** the server is configured without a checkpointer
- **THEN** state endpoints respond with a clear error rather than crashing

### Requirement: Store items

The system SHALL provide process-local key-value store endpoints: `POST /store/items` upserts an item under a `(namespace, key)` pair and `POST /store/items/search` searches items within a namespace.

#### Scenario: Upsert item

- **WHEN** a client posts an item with a namespace, key, and value
- **THEN** the item is stored and retrievable via search

#### Scenario: Search namespace

- **WHEN** a client searches a namespace that contains items
- **THEN** the response lists the matching items with their keys and values
