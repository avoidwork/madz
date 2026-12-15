# confluence-tool — Delta Spec

## ADDED Requirements

### Requirement: Confluence page version history
The system SHALL support a `history` action that returns the version list for a
page, paginated via `limit` and `start`. In `dc` mode the system SHALL query
`GET /rest/experimental/content/{id}/version`; in `cloud` mode it SHALL query the
v2 versions endpoint `GET /wiki/api/v2/pages/{id}/versions`. Each returned version
SHALL carry its number, author, and timestamp as provided by the server, so a
caller can count edits by a given user within a date range.

#### Scenario: Fetch version history in dc mode
- **WHEN** a user requests the `history` action with a page id in `dc` mode
- **THEN** the system queries `/rest/experimental/content/{id}/version` and returns the version list

#### Scenario: Fetch version history in cloud mode
- **WHEN** a user requests the `history` action with a page id in `cloud` mode
- **THEN** the system queries `/wiki/api/v2/pages/{id}/versions` and returns the version list

#### Scenario: Paginated version history
- **WHEN** a user requests the `history` action with `limit` and/or `start`
- **THEN** the system passes those values as query parameters to the version endpoint

#### Scenario: Version history for an unknown page
- **WHEN** the version endpoint returns 404 for the given page id
- **THEN** the system returns a structured error with the status

### Requirement: Expand passthrough on get and search
The system SHALL accept an optional `expand` input field and pass it through as an
`expand` query parameter on the `get` and `search` actions, so callers can request
server-side expansions such as `history.lastUpdated,version`. When `expand` is not
provided, existing default behavior SHALL be unchanged.

#### Scenario: Expand requested on get in dc mode
- **WHEN** a user requests `get` with an `expand` value in `dc` mode
- **THEN** the system sends the `expand` value as the `expand` query parameter

#### Scenario: Expand requested on search
- **WHEN** a user requests `search` with an `expand` value
- **THEN** the system sends the `expand` value as the `expand` query parameter

#### Scenario: No expand provided
- **WHEN** a user requests `get` or `search` without an `expand` value
- **THEN** the system behaves exactly as before this change