# Spec Delta

## MODIFIED Requirements

### Requirement: Destination resolves the config path
The system SHALL resolve the map's value — an environment variable name, not a config path — to the config dot-path madz already derives for it via the schema-driven reverse map, including record-typed config paths whose dynamic keys are only known at runtime. Resolution SHALL use the same env-name-to-dot-path resolution as environment materialization.

#### Scenario: Destination env var resolves to its config path
- **WHEN** the map maps `JIRA_CORP_TOKEN` to `JIRA_TOKEN` and `JIRA_TOKEN` is a known env var in the reverse map
- **THEN** the loader resolves `JIRA_TOKEN` to its config dot-path and writes the source value there

#### Scenario: Record destination resolves to a dynamic key
- **WHEN** the map maps `INJECTED_MCP_URL` to `MCP_<SERVER>_URL` and `MCP_<SERVER>_URL` matches a record pattern in the reverse map
- **THEN** the loader resolves it to `mcp.<server>.url` and writes the source value there

#### Scenario: Record sub-path destination resolves correctly
- **WHEN** the map maps a source variable to `MCP_<SERVER>_HEADERS` and `MCP_<SERVER>_HEADERS` matches a record sub-path template
- **THEN** the loader resolves it to `mcp.<server>.headers` and writes the source value there

#### Scenario: Invalid destination still throws
- **WHEN** the map maps a source variable to a destination that resolves through no schema-derived strategy (e.g. `NOT_A_REAL_DESTINATION`)
- **THEN** the loader throws an error naming the map variable and the destination
