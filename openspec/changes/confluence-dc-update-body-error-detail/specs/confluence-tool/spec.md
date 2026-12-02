## ADDED Requirements

### Requirement: Data Center update request body
In Data Center mode the system SHALL send `id` (as a string) and `type: "page"` in the body of a page update request, together with any supplied title, body and version.

#### Scenario: Data Center update body
- **WHEN** a user updates a page in `dc` mode with a title, body and version
- **THEN** the PUT body contains `id` as a string, `type` equal to `"page"`, the title, the storage body and the version number

### Requirement: Failure details surfaced
When a Confluence request fails, the system SHALL return the raw response `body` and, when the body is JSON with a string `message`, SHALL append that message to the error as `HTTP <status>: <message>`. Parsing SHALL be defensive, and credentials or request headers SHALL NOT appear in the error.

#### Scenario: JSON error message
- **WHEN** a request fails with status 400 and a JSON body containing a `message`
- **THEN** the result has `ok: false`, `error` of the form `HTTP 400: <message>`, and the raw `body`

#### Scenario: Non-JSON error body
- **WHEN** a request fails with a body that is not valid JSON
- **THEN** the result keeps the bare `error` and returns the raw `body`

#### Scenario: Empty error body
- **WHEN** a request fails with an empty body
- **THEN** the result keeps the bare `error`
