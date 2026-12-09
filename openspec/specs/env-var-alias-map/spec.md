# env-var-alias-map Specification

## Purpose

Lets operators remap externally-supplied environment variable names onto the environment variable names madz derives for config paths, via an environment-only base64-encoded JSON lookup map that overrides the destination.

## Requirements

### Requirement: Environment-only alias map
The system SHALL accept an explicit lookup map supplied entirely through the environment as base64-encoded JSON in a single environment variable, mapping externally-supplied environment variable names onto the environment variable names madz derives for config paths. The map is never read from `config.yaml`, and `config.yaml` is never edited, mounted, or overridden for it.

#### Scenario: Map is supplied through a single base64-encoded env var
- **WHEN** `MADZ_ENV_ALIAS_MAP` is set to a base64-encoded JSON object mapping `JIRA_CORP_TOKEN` to `JIRA_TOKEN`
- **THEN** the loader decodes the map and uses it to remap the source variable onto the destination

#### Scenario: Unset map changes nothing
- **WHEN** `MADZ_ENV_ALIAS_MAP` is not set in the environment
- **THEN** the loader treats it as "no map" and config resolution behavior is unchanged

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

### Requirement: Source supplies the value
The system SHALL write the source variable's value, read from the environment at resolution time, to the destination config path. The source wins; the destination is overwritten.

#### Scenario: Source value is written to the destination
- **WHEN** `JIRA_CORP_TOKEN` holds a value and the map maps it to `JIRA_TOKEN`
- **THEN** the destination config path receives `JIRA_CORP_TOKEN`'s value

#### Scenario: Destination is overwritten even when it already holds a value
- **WHEN** the destination config path already holds a value and the map maps a source variable onto it
- **THEN** the destination is overwritten with the source variable's value

### Requirement: Map is applied last
The system SHALL apply the alias map as the final step of config-structure work, after `syncEnv` and after `_resolveEnvRecursively`, so that no later resolution pass overwrites the mapped value.

#### Scenario: Mapped value survives later resolution passes
- **WHEN** the map is applied after `syncEnv` and `_resolveEnvRecursively`
- **THEN** the mapped value is not overwritten by a later pass

### Requirement: Strict validation of the map
The system SHALL validate the decoded map strictly. Invalid base64, non-object JSON, arrays, nested objects, and empty keys or values each throw an error naming the map variable and the defect. The map is never silently ignored when broken.

#### Scenario: Invalid base64 throws naming the map variable
- **WHEN** `MADZ_ENV_ALIAS_MAP` holds a value that is not valid base64
- **THEN** the loader throws an error naming `MADZ_ENV_ALIAS_MAP` and the base64 defect

#### Scenario: Non-object JSON throws naming the map variable
- **WHEN** `MADZ_ENV_ALIAS_MAP` decodes to a non-object JSON value (e.g., a string or number)
- **THEN** the loader throws an error naming `MADZ_ENV_ALIAS_MAP` and the non-object defect

#### Scenario: Array map throws naming the map variable
- **WHEN** `MADZ_ENV_ALIAS_MAP` decodes to a JSON array
- **THEN** the loader throws an error naming `MADZ_ENV_ALIAS_MAP` and the array defect

#### Scenario: Nested object value throws naming the map variable
- **WHEN** `MADZ_ENV_ALIAS_MAP` decodes to an object whose value is a nested object
- **THEN** the loader throws an error naming `MADZ_ENV_ALIAS_MAP` and the nested-object defect

#### Scenario: Empty key or value throws naming the map variable
- **WHEN** `MADZ_ENV_ALIAS_MAP` decodes to an object with an empty key or an empty value
- **THEN** the loader throws an error naming `MADZ_ENV_ALIAS_MAP` and the empty-key-or-value defect

### Requirement: Map carries names only
The system SHALL treat the map as carrying environment variable names on both sides. It never carries a value, and no resolved value is logged at any level.

#### Scenario: No resolved value is logged
- **WHEN** the map is applied
- **THEN** no resolved value is logged at any level
