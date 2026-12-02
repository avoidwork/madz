# Spec Delta

## MODIFIED Requirements

### Requirement: Configurable API mode for Cloud and Data Center
The system SHALL support a configurable `confluence.api` mode (`cloud` or `dc`) that selects the API path prefix and request/response shapes, defaulting to `cloud`. In `dc` mode the system SHALL target the Data Center REST v1 API (`/rest/api/...`) and use its request/response shapes.

#### Scenario: Cloud mode uses the v2 API path
- **WHEN** `confluence.api` is `cloud`
- **THEN** the system targets the v2 API path prefix

#### Scenario: DC mode uses the v1 API path
- **WHEN** `confluence.api` is `dc`
- **THEN** the system targets the v1 API path prefix (`/rest/api/...`)

#### Scenario: DC update includes id and type
- **WHEN** a user updates a page in `dc` mode
- **THEN** the system sends a PUT request whose body includes `id` (as a string) and `type: "page"` along with the title, body, and version

### Requirement: Input validation and error mapping
The system SHALL validate all Confluence tool input against a Zod schema before processing, rejecting unknown actions and invalid input, and SHALL map non-2xx Confluence responses to a structured error.

#### Scenario: Unknown action is rejected
- **WHEN** a user requests an action outside the supported enum
- **THEN** the system returns an error listing the valid actions

#### Scenario: Invalid CQL
- **WHEN** a CQL query is rejected by Confluence (400)
- **THEN** the system returns a structured error with the status and Confluence error body

#### Scenario: Unknown page id
- **WHEN** a user provides a page id that does not exist (404)
- **THEN** the system returns a structured error with the status

#### Scenario: Bad credentials
- **WHEN** the Confluence host returns 401
- **THEN** the system returns a structured error indicating authentication failed

#### Scenario: Error message surfaced from JSON body
- **WHEN** a non-2xx response has a JSON body with a `message` field
- **THEN** the system returns an error of the form `HTTP <status>: <message>` and includes the raw body

#### Scenario: Non-JSON error body handled defensively
- **WHEN** a non-2xx response has a non-JSON or empty body
- **THEN** the system returns a structured error without throwing and without echoing credentials or headers
