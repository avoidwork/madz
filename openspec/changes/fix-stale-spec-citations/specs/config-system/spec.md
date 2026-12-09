# config-system — Spec Delta

## MODIFIED Requirements

### Requirement: Configuration Loading and Validation
The system SHALL load all configuration from `config.yaml` via `src/config/loader.js`, validate it against Zod schemas in the `src/config/schemas/` directory (one schema file per config section, aggregated by `src/config/schemas/index.js`), and make it available to all subsystems through the `settings` singleton. The config MUST include a `persistence` section at the top level for configuring LangGraph checkpoint persistence with `mode` (string, default: `"memory"`) and optional `sqlite_path` (string, default: `"memory/checkpoints.db"`). The config MUST include a `subAgentsTemperature` section at the top level as a record mapping agent name strings to temperature numbers in the range [0, 2], defaulting to an empty object `{}`. The config MUST include an `mcp` section at the top level as an object with a `servers` record, defaulting to an empty object `{}`. The loading pipeline SHALL include a `syncEnv()` step between YAML parsing and env-var resolution that materializes missing config structure from environment variables.

#### Scenario: Configuration is loaded from YAML file
- **WHEN** the application starts and reads `config.yaml`
- **THEN** all defined sections (`providers`, `memory`, `session`, `sandbox`, `skills`, `telemetry`, `tui`, `persistence`, `mcp`) are loaded and validated

#### Scenario: syncEnv materializes missing structure before env-var resolution
- **WHEN** `config.yaml` does not define a `vector.projects.myProject` section but env vars like `VECTOR_PROJECTS_MYPROJECT_ROOT_DIR` and `VECTOR_PROJECTS_MYPROJECT_DB_PATH` are set
- **THEN** `syncEnv()` creates the missing structure in the raw config object before `_resolveEnvRecursively()` resolves the leaf values

#### Scenario: Persistence defaults apply
- **WHEN** `config.yaml` has no `persistence` section or `persistence.mode` is absent
- **THEN** the system defaults `mode` to `"memory"` and `sqlite_path` to `"memory/checkpoints.db"`

#### Scenario: Persistence mode validation
- **WHEN** `config.yaml` sets `persistence.mode` to an unsupported value (e.g., `"redis"`)
- **THEN** the application logs a warning and falls back to `"memory"` mode

#### Scenario: subAgentsTemperature defaults to empty object
- **WHEN** `config.yaml` has no `subAgentsTemperature` section
- **THEN** the system defaults `subAgentsTemperature` to an empty object `{}`

#### Scenario: subAgentsTemperature validation rejects invalid values
- **WHEN** `config.yaml` sets `subAgentsTemperature.coding` to a value outside 0–2 range
- **THEN** the application logs a validation error and rejects the configuration

#### Scenario: mcp section defaults to empty object
- **WHEN** `config.yaml` has no `mcp` section
- **THEN** the system defaults `mcp` to an empty object `{}` with no servers registered

#### Scenario: mcp servers are validated
- **WHEN** `config.yaml` sets `mcp.servers.<name>` with an invalid transport
- **THEN** the application logs a validation error and rejects the configuration

### Requirement: Runtime Config Mutation
The system SHALL provide a dedicated config mutator (`applyDotPathMutation` in `src/config/patch.js`, composed with persistence by `setConfigValue()` in `src/config/loader.js`) that applies dot-path mutations to the deserialized `config.yaml`, validates via zod, and persists to disk — enabling dynamic adjustment of sandbox parameters, memory policies, skill permissions, and provider assignments without restarting the harness. Mutation is exposed to the TUI via `/config set <path> <value>`, which routes through `setConfigValue` (imported by `src/tui/conversationArea.js` via the command parser's `_setConfigValue` context hook).

#### Scenario: User changes temperature at runtime
- **WHEN** the user types `/config set inference.temperature 0.7`
- **THEN** the config mutator updates the in-memory config, validates via zod, persists the change to `config.yaml`, and applies it to active provider invocations

#### Scenario: User pauses a skill at runtime
- **WHEN** the user types `/config set skills.<name>.disabled true`
- **THEN** the config mutator updates the in-memory config, persists the change to `config.yaml`, and the skill is removed from the active registry without restarting