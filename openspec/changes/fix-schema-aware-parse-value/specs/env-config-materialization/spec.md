# Spec Delta

## MODIFIED Requirements

### Requirement: Environment variable config materialization
The system SHALL materialize missing config structure from environment variables when the corresponding YAML path does not exist in `config.yaml`, enabling full configuration via environment variables without editing YAML files. Env values SHALL be coerced according to the destination schema's type when that type is known, and coercion SHALL be lossless when the destination type is unknown.

#### Scenario: syncEnv materializes a missing vector project from env vars
- **WHEN** `VECTOR_PROJECTS_MYPROJECT_ROOT_DIR` and `VECTOR_PROJECTS_MYPROJECT_DB_PATH` are set in the environment but `vector.projects.myProject` does not exist in `config.yaml`
- **THEN** `syncEnv()` creates the intermediate objects (`vector`, `projects`, `myProject`) and sets the leaf values, making the project available in the resolved config

#### Scenario: syncEnv materializes array elements from env vars with numeric suffixes
- **WHEN** `VECTOR_PROJECTS_MYPROJECT_INCLUDE_0` through `VECTOR_PROJECTS_MYPROJECT_INCLUDE_2` are set in the environment
- **THEN** `syncEnv()` creates an array at `vector.projects.myProject.include` with the three values at the correct indices

#### Scenario: syncEnv respects prefix allowlist
- **WHEN** an env var like `PATH` or `HOME` is set (not matching any known config section prefix)
- **THEN** `syncEnv()` ignores it and does not materialize any config structure

#### Scenario: syncEnv is idempotent when YAML already has the key
- **WHEN** a config path already exists in the YAML tree (e.g., `providers.openai.credentials.apiKey`)
- **THEN** `syncEnv()` does not override the existing value, even if the corresponding env var is set

#### Scenario: syncEnv handles DROPPED_KEYS containers via schema reverse mapping
- **WHEN** `OPENAI_API_KEY` is set in the environment and `providers.openai` does not exist in YAML
- **THEN** `syncEnv()` materializes the full path `providers.openai.credentials.apiKey`, including the `credentials` container that would be dropped by `_resolveEnvRecursively()`

#### Scenario: syncEnv fills array index gaps with null placeholders
- **WHEN** env vars define array indices 0 and 2 but not 1 (e.g., `VECTOR_PROJECTS_MYPROJECT_INCLUDE_0` and `VECTOR_PROJECTS_MYPROJECT_INCLUDE_2`)
- **THEN** `syncEnv()` creates an array with `null` at index 1 to maintain correct positioning

## ADDED Requirements

### Requirement: Schema-aware env value coercion
The system SHALL coerce env values according to the destination schema's type when that type is known, and SHALL coerce losslessly when the destination type is unknown.

#### Scenario: Numeric-only token for a string field stays a string
- **WHEN** `JIRA_TOKEN=0123456789` is set in the environment and `jira.token` is a string field in the schema
- **THEN** the resolved config holds the string `"0123456789"` at `jira.token`, byte for byte, and validation succeeds

#### Scenario: Numeric value for a number field becomes a Number
- **WHEN** an env var destined for a number field (e.g., `MEMORY_MAX_ENTRIES=300`) is set
- **THEN** the resolved config holds the Number `300` at that path

#### Scenario: Boolean strings for a boolean field become booleans
- **WHEN** an env var destined for a boolean field is set to `"true"` or `"false"`
- **THEN** the resolved config holds the corresponding boolean at that path

#### Scenario: Lossy numeric coercion is refused when the destination type is unknown
- **WHEN** an env value with a leading zero or beyond-2^53 precision (e.g., `"0123456789"`, `"1234567890123456789"`) is destined for a path whose schema type cannot be resolved
- **THEN** the value stays a string, because the round-trip `String(Number(str)) === str` does not hold