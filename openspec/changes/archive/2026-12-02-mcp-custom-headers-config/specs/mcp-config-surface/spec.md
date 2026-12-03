# Spec Delta

## ADDED Requirements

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
