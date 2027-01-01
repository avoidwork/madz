## Purpose
Defines how the harness loads, validates, and exposes configuration from a single `config.yaml` source of truth, including LLM provider settings.

## Requirements

### Requirement: Centralized Configuration File
The system SHALL load all configuration from a single `config.yaml` file located in the project root directory using YAML parsing.

#### Scenario: System loads config.yaml on startup
- **WHEN** the harness starts
- **THEN** it reads and parses `config.yaml`, merging defaults for any missing sections

#### Scenario: Missing required config fields use defaults
- **WHEN** `config.yaml` omits an optional field such as `telemetry.sampling.ratio`
- **THEN** the system applies the documented default value

### Requirement: LLM Provider Configuration
The system SHALL support configuration of multiple LLM providers including OpenAI-compatible APIs, local model deployments, and custom cloud endpoints, each specifying base URL, model identifier, authentication, rate limits, temperature, and fallback routing. Each provider config SHALL include an `enabled` boolean field defaulting to `true`, and the active provider SHALL be the first provider whose `enabled !== false`. The `maxTokens` provider setting SHALL allow `-1` (unlimited / no cap) and SHALL default to `-1`.

#### Scenario: User configures an OpenAI-compatible provider
- **WHEN** `config.yaml` contains a provider entry with `type: openai`
- **THEN** the system initializes the provider client using the specified base URL and model

#### Scenario: Provider falls back to second provider on failure
- **WHEN** the primary configured provider returns a consistent error
- **THEN** the system switches to the next provider listed in `fallback_order`

#### Scenario: maxTokens defaults to -1 (unlimited)
- **WHEN** a provider entry omits `maxTokens`
- **THEN** the schema applies the default value of `-1`

#### Scenario: maxTokens accepts -1
- **WHEN** a provider entry sets `maxTokens: -1`
- **THEN** the schema accepts the value (no positive-integer constraint violation)

#### Scenario: maxTokens rejects a value below -1
- **WHEN** a provider entry sets `maxTokens: -2`
- **THEN** the schema rejects the value with a validation error

#### Scenario: Provider enabled defaults to true
- **WHEN** a provider entry omits `enabled`
- **THEN** the schema applies the default value of `true`

#### Scenario: Active provider is the first enabled provider
- **WHEN** `config.providers` has multiple providers and the first is disabled while a later one is enabled
- **THEN** the system selects the first enabled provider as active

### Requirement: Configuration Validation
The system SHALL validate all `config.yaml` contents against a zod-based schema on boot and on runtime mutation, rejecting invalid configurations with a structured error message.

#### Scenario: Invalid provider config is rejected
- **WHEN** a provider entry is missing a `base_url` field
- **THEN** the system logs a validation error and refuses to initialize that provider

#### Scenario: Runtime config mutation is validated
- **WHEN** the user sets a config value via TUI command (`:config set`)
- **THEN** the system validates the new value against the schema before applying it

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

### Requirement: Telemetry Configuration
The system SHALL configure OpenTelemetry export settings (format, endpoint, sampling rate, redaction policies) within `config.yaml` under a `telemetry` section.

#### Scenario: User configures OTEL console exporter
- **WHEN** `config.yaml` sets `telemetry.exporter: console`
- **THEN** the system initializes the trace provider with a console exporter and begins emitting spans

#### Scenario: User configures sensitive field redaction
- **WHEN** `config.yaml` sets `telemetry.redact.paths` to include `credentials.apiKey`
- **THEN** all span attributes matching the path are redacted before export

### Requirement: Environment variable config materialization
The system SHALL materialize missing config structure from environment variables when the corresponding YAML path does not exist in `config.yaml`, enabling full configuration via environment variables without editing YAML files. See `specs/env-config-materialization/spec.md` for detailed requirements.

#### Scenario: Env var materializes a missing config path
- **WHEN** `config.yaml` omits a config path but a corresponding environment variable is set
- **THEN** the system materializes the missing structure from the environment variable before resolving leaf values

### Requirement: Config keys surfaced in config.yaml
The system SHALL include the five surfaced keys (`calendar.active`, `providers.fal`, `memory.maxEntries`, `tui.statusBar.project`, `schedules.logPath`) in `config.yaml` with their current effective defaults, and SHALL add the matching field to the relevant Zod schema under `src/config/schemas/` so env-var overrides resolve through `buildReverseMap()`.

#### Scenario: memory.maxEntries is added to MemorySchema
- **WHEN** `buildReverseMap(ConfigSchema)` is invoked
- **THEN** the reverse map contains `MEMORY_MAX_ENTRIES` mapped to `memory.maxEntries`

#### Scenario: calendar.active is in the schema
- **WHEN** `buildReverseMap(ConfigSchema)` is invoked
- **THEN** the reverse map contains `CALENDAR_ACTIVE` mapped to `calendar.active`

#### Scenario: tui.statusBar.project is in the schema
- **WHEN** `buildReverseMap(ConfigSchema)` is invoked
- **THEN** the reverse map contains `TUI_STATUS_BAR_PROJECT` mapped to `tui.statusBar.project`

#### Scenario: schedules.logPath is in the schema
- **WHEN** `buildReverseMap(ConfigSchema)` is invoked
- **THEN** the reverse map contains `SCHEDULES_LOG_PATH` mapped to `schedules.logPath`

### Requirement: Immutable application root field
The config SHALL include a top-level `appPath` field (string, default `""`) representing the stable application root. The field SHALL be pinned once at bootstrap to the bootstrap-time working directory, normalized to an absolute, existing directory, and SHALL NOT be mutated afterward. It is distinct from `cwd`, which continues to track the live process working directory.

#### Scenario: appPath is populated at bootstrap
- **WHEN** the harness completes bootstrap
- **THEN** `config.appPath` is the absolute, existing application root captured before any project switch
- **AND** `config.cwd` continues to reflect the live process working directory

#### Scenario: appPath is never mutated after bootstrap
- **WHEN** the user switches projects after bootstrap
- **THEN** `config.appPath` retains its bootstrap-time value
- **AND** only `config.cwd` changes to reflect the selected project

### Requirement: Web relay config section
The system SHALL include a `webRelay` section at the top level of the config schema, with fields for enabled, host, port, allowedOrigins, maxSessions, and idleTimeoutMs, and SHALL surface it in `config.yaml`.

#### Scenario: Web relay config validated
- **WHEN** the config is loaded with a `webRelay` section
- **THEN** the system validates it against the `webRelay` Zod schema and applies the configured defaults

#### Scenario: Web relay config defaults applied
- **WHEN** the config is loaded without a `webRelay` section
- **THEN** the system applies the default `webRelay` values (enabled false, host 0.0.0.0, port 3000, allowedOrigins http://localhost:3000)

### Requirement: Dynamic prompt config section

The system SHALL support a `dynamicPrompt` configuration section validated by a zod schema in `src/config/schemas/` and registered in the root `ConfigSchema`, so it is loaded, validated, and exposed by the config loader like every other section.

#### Scenario: Section present with defaults

- **WHEN** `config.yaml` omits the `dynamicPrompt` section
- **THEN** the resolved config exposes `dynamicPrompt` with `enabled: false`, an empty `fragments` array, and a positive default `maxSectionChars`

### Requirement: Dynamic prompt fragment shape

Each `dynamicPrompt` fragment SHALL have a `when` object with a required `featureFlag` string (the runtime context feature flag name that gates it) and a required non-empty `text` string (the prompt section to append).

#### Scenario: Valid fragments accepted

- **WHEN** `config.yaml` defines fragments with `when.featureFlag` and `text`
- **THEN** the resolved config exposes the fragments unchanged

#### Scenario: Invalid fragment rejected

- **WHEN** a fragment omits `text` or provides a non-string `featureFlag`
- **THEN** config validation fails with a clear error

### Requirement: Dynamic prompt defaults are production-safe

With no configuration, the `dynamicPrompt` section SHALL produce no dynamic fragments: `enabled` defaults to `false` and `fragments` defaults to empty.

#### Scenario: Unconfigured section appends nothing

- **WHEN** no `dynamicPrompt` configuration exists
- **THEN** no dynamic prompt sections are appended to any system prompt
