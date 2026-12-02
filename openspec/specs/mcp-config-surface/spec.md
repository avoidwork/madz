# mcp-config-surface Specification

## Purpose

Exposes the root-level `mcp` config section in `config.yaml` and supports configuring MCP servers via `MCP_<SERVER>_<FIELD>` environment variables, including a flat `env` record for stdio servers.

## Requirements

### Requirement: MCP config section is present in config.yaml
The system SHALL ship a root-level `mcp` section in `config.yaml` with example server entries matching the MCP server schema, so users can configure MCP servers through the config file.

#### Scenario: config.yaml contains an mcp section
- **WHEN** the shipped `config.yaml` is loaded
- **THEN** it contains a root-level `mcp` key with at least one example server entry

#### Scenario: Example entries match the schema
- **WHEN** the `mcp` section is validated against the MCP server schema
- **THEN** each example server entry passes validation for its transport variant

### Requirement: MCP servers are configurable via environment variables
The system SHALL materialize `MCP_<SERVER>_<FIELD>` environment variables into the `mcp.<server>.<field>` config path, enabling MCP server configuration without editing `config.yaml`.

#### Scenario: http server env vars materialize
- **WHEN** `MCP_DOCS_TRANSPORT=http` and `MCP_DOCS_URL=https://example.com/mcp` are set
- **THEN** the config contains `mcp.docs.transport = "http"` and `mcp.docs.url = "https://example.com/mcp"`

#### Scenario: stdio server env vars materialize
- **WHEN** `MCP_LOCALFS_TRANSPORT=stdio` and `MCP_LOCALFS_COMMAND=npx` are set
- **THEN** the config contains `mcp["local-fs"].transport = "stdio"` and `mcp["local-fs"].command = "npx"`

### Requirement: stdio env vars materialize as a flat record
The system SHALL materialize `MCP_<SERVER>_ENV_<KEY>` environment variables as a flat `string -> string` record under `mcp.<server>.env`, not as a nested object.

#### Scenario: env var materializes flat
- **WHEN** `MCP_LOCALFS_ENV_API_KEY=secret` is set
- **THEN** the config contains `mcp["local-fs"].env.API_KEY = "secret"` as a flat record

#### Scenario: nested env object is rejected
- **WHEN** a stdio server's `env` value is a nested object (e.g. `{ api: { key: "..." } }`)
- **THEN** the config fails schema validation because `env` must be a flat `string -> string` record

### Requirement: http/sse MCP servers support OAuth2 auth fields
The system SHALL accept optional `headers` (a flat `string -> string` record) and a typed `authProvider` field on `http` and `sse` MCP server configs, so OAuth2-protected remote MCP servers can be configured. The `authProvider` field SHALL be a typed object (an OAuth client provider config) rather than an opaque `unknown` value, so its sub-fields can be materialized from environment variables. The `stdio` transport SHALL NOT accept these fields.

#### Scenario: http server accepts headers and authProvider
- **WHEN** an `http` MCP server config includes `headers` and a typed `authProvider`
- **THEN** the config passes schema validation and the fields are preserved

#### Scenario: sse server accepts headers and authProvider
- **WHEN** an `sse` MCP server config includes `headers` and a typed `authProvider`
- **THEN** the config passes schema validation and the fields are preserved

#### Scenario: stdio server rejects headers
- **WHEN** a `stdio` MCP server config includes `headers`
- **THEN** the config fails schema validation

#### Scenario: headers must be a flat string record
- **WHEN** an `http` MCP server config includes `headers` with a non-string value (e.g. a nested object)
- **THEN** the config fails schema validation

#### Scenario: authProvider must be a typed object
- **WHEN** an `http` MCP server config includes an `authProvider` that is not a valid typed object (e.g. a scalar or an object with invalid field types)
- **THEN** the config fails schema validation

### Requirement: OAuth2 auth fields flow through to the MCP adapter
The system SHALL pass the `headers` and `authProvider` fields of an `http`/`sse` MCP server config through to the MCP adapter unchanged, so the adapter can perform OAuth2 authentication.

#### Scenario: adapter receives auth fields
- **WHEN** an `http`/`sse` MCP server config includes `headers` and `authProvider`
- **THEN** the MCP adapter is constructed with those fields present in its connection params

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
