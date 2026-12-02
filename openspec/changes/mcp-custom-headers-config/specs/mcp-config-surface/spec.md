# Spec Delta

## ADDED Requirements

### Requirement: Header names from env vars are normalized to HTTP header names
The system SHALL normalize header names derived from `MCP_<SERVER>_HEADERS_<HEADER>` environment variables so that underscore-separated segments map to hyphenated HTTP header names (e.g. `MCP_FOO_HEADERS_X_API_KEY` produces the header `X-API-KEY`), because environment variable names cannot contain hyphens. The normalized header names SHALL be validated as RFC 7230 tokens before being passed to the MCP adapter, guarding against header/CRLF injection.

#### Scenario: underscore header name maps to hyphen
- **WHEN** `MCP_FOO_HEADERS_X_API_KEY=secret` is set
- **THEN** the `mcp.foo.headers` config contains a header named `X-API-KEY` with value `secret`

#### Scenario: existing hyphenated YAML headers pass through unchanged
- **WHEN** an `http`/`sse` MCP server config defines `headers` with a hyphenated name (e.g. `X-Api-Key`) in `config.yaml`
- **THEN** the header name is passed to the MCP adapter unchanged

#### Scenario: invalid header name is rejected
- **WHEN** a header name derived from an env var contains characters that are not valid RFC 7230 token characters (e.g. a CRLF or space)
- **THEN** the header is rejected rather than sent on the outbound request

#### Scenario: multiple headers for the same server
- **WHEN** multiple `MCP_FOO_HEADERS_<HEADER>` environment variables are set for the same server
- **THEN** all of them are normalized and included in the `mcp.foo.headers` config

#### Scenario: empty header value is handled
- **WHEN** a `MCP_FOO_HEADERS_<HEADER>` environment variable is set to an empty value
- **THEN** the header is handled gracefully without crashing the config load
