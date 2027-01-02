# web-search-tool

## MODIFIED Requirements

### Requirement: Success returns a native structured object

The `web` domain tool's `search` action SHALL return a native structured object `{ ok: true, backend, query, results }` on a successful search, rather than a `JSON.stringify`-wrapped string. The former `searchWeb` tool name SHALL NOT be registered; web search is the `search` action of the `web` domain tool.

#### Scenario: Successful search returns a native object

- **WHEN** a search completes successfully
- **THEN** the tool returns an object with `ok` set to `true`, the detected `backend`, the original `query`, and the `results` array

#### Scenario: Success result is not a string

- **WHEN** a search completes successfully
- **THEN** the returned value is a native object and not a serialized JSON string

### Requirement: Failure returns a native structured object

The `search` action SHALL return a native structured object `{ ok: false, error }` on failure, rather than a `JSON.stringify`-wrapped string.

#### Scenario: Invalid query returns a native error object

- **WHEN** the query is missing, empty, or not a non-empty string
- **THEN** the tool returns an object with `ok` set to `false` and an `error` message describing the invalid query

#### Scenario: Backend search failure returns a native error object

- **WHEN** the underlying search backend fails
- **THEN** the tool returns an object with `ok` set to `false` and an `error` message describing the failure

#### Scenario: Failure result is not a string

- **WHEN** a search fails
- **THEN** the returned value is a native object and not a serialized JSON string

## ADDED Requirements

### Requirement: Web tool dispatches on an action enum

The `web` domain tool SHALL expose web search and browser automation as the `search` and `browse` actions of a single tool, dispatching on an `action` enum. The former `searchWeb` and `browser` tool names SHALL NOT be registered.

#### Scenario: Search action performs a web search
- **WHEN** the `web` tool is invoked with `action: search` and a valid query
- **THEN** the system performs the search and returns the structured result

#### Scenario: Browse action drives the browser
- **WHEN** the `web` tool is invoked with `action: browse` and a valid browser operation
- **THEN** the system performs the browser operation and returns the structured result

#### Scenario: Unknown action is rejected
- **WHEN** the `web` tool is invoked with an `action` value outside its enum
- **THEN** the system returns a structured error identifying the invalid action