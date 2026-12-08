# Spec Delta

## MODIFIED Requirements

### Requirement: Environment variable config materialization

The system SHALL materialize missing config structure from environment variables when the corresponding YAML path does not exist in `config.yaml`, enabling full configuration via environment variables without editing YAML files. Before the prefix allowlist is consulted, the system SHALL consult the explicit env-var alias map; a variable named in that map SHALL be placed at its mapped dot-path regardless of whether its first segment passes the allowlist.

#### Scenario: syncEnv materializes a missing vector project from env vars

- **WHEN** `VECTOR_PROJECTS_MYPROJECT_ROOT_DIR` and `VECTOR_PROJECTS_MYPROJECT_DB_PATH` are set in the environment but `vector.projects.myProject` does not exist in `config.yaml`
- **THEN** `syncEnv()` creates the intermediate objects (`vector`, `projects`, `myProject`) and sets the leaf values, making the project available in the resolved config

#### Scenario: syncEnv materializes array elements from env vars with numeric suffixes

- **WHEN** `VECTOR_PROJECTS_MYPROJECT_INCLUDE_0` through `VECTOR_PROJECTS_MYPROJECT_INCLUDE_2` are set in the environment
- **THEN** `syncEnv()` creates an array at `vector.projects.myProject.include` with the three values at the correct indices

#### Scenario: syncEnv respects prefix allowlist

- **WHEN** an env var like `PATH` or `HOME` is set (not matching any known config section prefix) and it is not named in the env-var alias map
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

#### Scenario: syncEnv places an aliased variable ahead of the allowlist

- **WHEN** an env var named in the env-var alias map is set, and its first segment would not pass the prefix allowlist
- **THEN** `syncEnv()` places it at the mapped dot-path and skips the reverse-map and heuristic fallbacks for that variable