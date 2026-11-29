# Spec Delta

## ADDED Requirements

### Requirement: Callback server stopped after flow completes or is cancelled

The system SHALL stop the callback server and clear its response store entry after the browser flow completes or is cancelled, on every exit path.

#### Scenario: Server stopped after flow completes

- **WHEN** the browser flow completes (the user finishes authorization or cancels)
- **THEN** the callback server is stopped and its response store entry is cleared

#### Scenario: Server stopped when flow is cancelled

- **WHEN** the user cancels the browser flow
- **THEN** the callback server is stopped and its response store entry is cleared

### Requirement: Callback server binds to loopback

The system SHALL bind the callback server to the loopback interface by default so the unauthenticated callback endpoint is not exposed to the network, and the redirect URL SHALL be consistent with the bound address.

#### Scenario: Server binds to loopback

- **WHEN** the callback server starts
- **THEN** it binds to the loopback interface and the redirect URL points at the loopback address

## MODIFIED Requirements

### Requirement: Callback server enforces a timeout

The system SHALL enforce a timeout on the callback port so the flow does not wait indefinitely for a redirect, and SHALL stop the callback server and clear its response store entry when the timeout elapses.

#### Scenario: Callback times out

- **WHEN** no redirect arrives within the configured timeout
- **THEN** the callback server records a timeout, stops the server, and clears the response store entry so the flow can proceed to a failure signal

### Requirement: Silent poller resumes the graph

The system SHALL run a background poller that watches the response store and resumes the agent graph with the captured code for the current flow when it arrives, without requiring user keystrokes, and SHALL read the current flow's response rather than the globally-latest entry.

#### Scenario: Code arrives and graph resumes

- **WHEN** the callback server stores a code for the current flow in the response store
- **THEN** the poller resumes the graph with that flow's code as the resume value

#### Scenario: Poller gives up on timeout

- **WHEN** no code arrives within the poller's timeout
- **THEN** the poller resumes the graph with a failure signal so the agent does not hang

#### Scenario: Stale entry from a prior flow is not resumed

- **WHEN** a new clarify flow starts and a stale entry exists in the response store from a prior flow
- **THEN** the poller does not resume the new flow with the stale entry
