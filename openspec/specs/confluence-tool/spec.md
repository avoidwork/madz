# confluence-tool Specification

## Purpose
Provides managing Confluence Cloud wiki pages (search, get, create, update, delete, and metadata lookups for spaces, pages, labels, attachments) via the REST API v2, authenticating with a personal access token and targeting only the configured `confluence.baseUrl`.

## Requirements

### Requirement: Confluence page search
The system SHALL execute a CQL search against Confluence Cloud and return matching pages, supporting pagination via `limit` and `start` and optional excerpt text.

#### Scenario: Search by CQL
- **WHEN** a user provides a CQL query
- **THEN** the system executes the search and returns the matching pages with pagination metadata

#### Scenario: Empty search results
- **WHEN** a CQL query matches no pages
- **THEN** the system returns an empty result set without error

#### Scenario: Paginated results
- **WHEN** a search returns more pages than `limit`
- **THEN** the system returns the first page and exposes `start`/`limit` so the caller can page

### Requirement: Confluence page read and mutation
The system SHALL support reading a single page by id or title and mutating page body, title, and version.

#### Scenario: Get a page by id
- **WHEN** a user provides a valid page id
- **THEN** the system returns the page details

#### Scenario: Get a page by title
- **WHEN** a user provides a page title and a space key
- **THEN** the system returns the matching page details

#### Scenario: Create a page
- **WHEN** a user provides a space key, title, and body
- **THEN** the system creates the page and returns the new page id

#### Scenario: Update a page
- **WHEN** a user provides a page id and new body/title/version
- **THEN** the system updates the page and returns the updated page

#### Scenario: Delete a page
- **WHEN** a user provides a valid page id
- **THEN** the system deletes the page

### Requirement: Confluence metadata lookups
The system SHALL support metadata lookups for spaces, pages, labels, and attachments.

#### Scenario: List spaces
- **WHEN** a user requests the spaces list
- **THEN** the system returns the available spaces

#### Scenario: List pages in a space
- **WHEN** a user requests pages for a space key
- **THEN** the system returns the pages in that space

#### Scenario: List labels on a page
- **WHEN** a user requests labels for a page id
- **THEN** the system returns the labels on that page

#### Scenario: List attachments on a page
- **WHEN** a user requests attachments for a page id
- **THEN** the system returns the attachments on that page

### Requirement: Server-side configuration and authentication
The system SHALL read its settings from the `confluence` config section, each mappable from an environment variable: `enabled` (`CONFLUENCE_ENABLED`), `baseUrl` (`CONFLUENCE_BASE_URL`), `token` (`CONFLUENCE_TOKEN`), `rateLimit` and `timeout`. The system SHALL authenticate with the personal access token as `Authorization: Bearer <token>`. Secrets SHALL NOT appear in tool input or output, and the tool input SHALL NOT accept a token, credential name, or base URL.

#### Scenario: Token sent as a bearer token
- **WHEN** `confluence.token` is set
- **THEN** the system attaches `Authorization: Bearer <token>` to the request without exposing the token

#### Scenario: No token configured
- **WHEN** `confluence.token` is not set
- **THEN** the system sends the request without an Authorization header

#### Scenario: Tool disabled
- **WHEN** `confluence.enabled` is `false`
- **THEN** the `confluence` tool is not registered

#### Scenario: Missing base URL
- **WHEN** `confluence.baseUrl` is not set
- **THEN** the system returns an error indicating the base URL is not configured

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

### Requirement: Single configured target
The system SHALL send every request to the configured `confluence.baseUrl` only. The model SHALL NOT be able to supply or override the target host, so no separate allowlist is configured.

#### Scenario: Base URL cannot be overridden by input
- **WHEN** a user passes a `baseUrl` in the tool input
- **THEN** the system rejects the input as invalid

### Requirement: Rate-limit handling
The system SHALL retry on 429 responses using the shared per-host rate limiter and retry budget.

#### Scenario: 429 response is retried
- **WHEN** the Confluence host returns 429
- **THEN** the system retries within the configured retry budget before surfacing the error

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

### Requirement: Reject non-JSON responses on JSON API calls
The system SHALL treat a successful (2xx) response whose `content-type` is not JSON as a failure on a JSON API call, returning a diagnostic rather than a silent success.

#### Scenario: HTML response is rejected
- **WHEN** a JSON API call returns 200 with an HTML body (e.g. a login page)
- **THEN** the system returns `ok: false` with a diagnostic indicating the response was not JSON

### Requirement: Detect login redirects
The system SHALL detect responses that redirect to a login page (a redirect target containing `/login.action` or `permissionViolation`) and fail fast with an authentication/endpoint diagnostic rather than following the redirect.

#### Scenario: Login redirect is detected
- **WHEN** a request is redirected to a path containing `/login.action` or `permissionViolation`
- **THEN** the system returns `ok: false` with a diagnostic indicating authentication was rejected or the endpoint was not found

### Requirement: Correct search endpoint per mode
The system SHALL use the correct search endpoint for the configured mode: the v2 search endpoint in `cloud` mode and the v1 search endpoint (`/rest/api/search`) in `dc` mode.

#### Scenario: DC mode searches via the v1 search endpoint
- **WHEN** `confluence.api` is `dc` and a search is requested
- **THEN** the system queries the v1 search endpoint with the CQL

#### Scenario: Cloud mode searches via the v2 search endpoint
- **WHEN** `confluence.api` is `cloud` and a search is requested
- **THEN** the system queries the v2 search endpoint with the CQL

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
