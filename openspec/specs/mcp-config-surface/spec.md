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

### Requirement: Custom headers are configured via a base64-encoded JSON env var
The system SHALL allow custom HTTP headers for an `http`/`sse` MCP server to be configured via a single `MCP_<SERVER>_HEADERS` environment variable whose value is a base64-encoded JSON object mapping header names to values. The config loader SHALL decode the base64 JSON and materialize the result into `mcp.<server>.headers` as a `string -> string` record, because environment variable names cannot contain hyphens and encoding header names into the env-var name would mangle them.

#### Scenario: base64-encoded headers materialize as a record
- **WHEN** `MCP_FOO_HEADERS` is set to the base64 encoding of `{"X-Api-Key":"secret","X-Tenant-Id":"tenant-1"}`
- **THEN** the `mcp.foo.headers` config contains a record with `X-Api-Key` and `X-Tenant-Id` mapped to their values

#### Scenario: header names with hyphens are preserved
- **WHEN** a header name containing hyphens (e.g. `X-Api-Key`) is present in the base64-encoded JSON
- **THEN** the header name is preserved as-is in the `mcp.<server>.headers` config

#### Scenario: multiple headers for the same server
- **WHEN** the base64-encoded JSON contains multiple header entries for the same server
- **THEN** all of them are materialized into the `mcp.<server>.headers` config

#### Scenario: existing YAML-configured headers pass through unchanged
- **WHEN** an `http`/`sse` MCP server config defines `headers` in `config.yaml`
- **THEN** the header names are passed to the MCP adapter unchanged

#### Scenario: non-base64 env var values are left as strings
- **WHEN** an env var value is not valid base64 JSON
- **THEN** the value is materialized as a plain string, unchanged
