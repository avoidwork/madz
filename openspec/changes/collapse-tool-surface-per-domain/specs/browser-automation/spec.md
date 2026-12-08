# browser-automation

## MODIFIED Requirements

### Requirement: Browser tool drives a headless browser

The system SHALL provide browser automation as the `browse` action of the `web` domain tool, driving a real headless Chromium browser via `puppeteer-core` and reusing the `launchBrowser`/`openPage` helpers in `src/tools/web/browse.js`. The former `browser` tool name SHALL NOT be registered.

#### Scenario: Tool is registered
- **WHEN** the tool registry is built via `buildToolConfig`
- **THEN** the `web` tool is present in the returned tool list when the `network:outbound` permission is enabled

#### Scenario: Browser launches against system Chromium
- **WHEN** the `browse` action is invoked
- **THEN** it launches a headless Chromium via `launchBrowser` and closes the browser in a `finally` block

### Requirement: Browser tool returns native structured objects

The system SHALL return native structured objects from the `browse` action's impl function instead of `JSON.stringify`-wrapped strings. On success the result SHALL be `{ ok: true, ...actionResult, sessionId }`; on failure it SHALL be `{ ok: false, error, sessionId? }`.

#### Scenario: Success returns a native object
- **WHEN** the `browse` action completes an operation successfully
- **THEN** the caller receives a native object with `ok: true`, the action result fields, and a `sessionId`

#### Scenario: Failure returns a native object
- **WHEN** the `browse` action encounters an error during an operation
- **THEN** the caller receives a native object with `ok: false` and an `error` message

#### Scenario: Return value is not a serialized string
- **WHEN** the `browse` action is invoked
- **THEN** the returned value is a native object, not a `JSON.stringify` string
