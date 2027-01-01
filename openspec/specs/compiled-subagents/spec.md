# compiled-subagents Specification

## Purpose

TBD - created by archiving change compiled-subagent-support. Update Purpose after archive.

## Requirements

### Requirement: Compiled graph configuration

The system SHALL provide a `compiledGraphs` configuration section keyed by subagent name. Each entry SHALL require a `path` (module file path) and a `name` (exported graph variable name), and MAY specify `description`, a `tools` allowlist, and `mode` (`isolated`|`fork`). The section SHALL default to empty so the feature is off unless explicitly configured.

#### Scenario: Compiled graph config is empty by default

- **WHEN** no `compiledGraphs` section is configured
- **THEN** the resolved config SHALL contain an empty `compiledGraphs` object
- **THEN** no compiled subagent definitions SHALL be produced

#### Scenario: Compiled graph config is validated

- **WHEN** a `compiledGraphs` entry is configured with a `path` and a `name`
- **THEN** the config SHALL validate and expose the entry
- **THEN** a compiled subagent definition SHALL be produced for that entry

#### Scenario: Incomplete entries are rejected

- **WHEN** a `compiledGraphs` entry is missing `path` or `name`, or either is empty
- **THEN** config validation SHALL reject the entry

### Requirement: Import path security validation

The system SHALL validate each configured graph import path before importing it. A path SHALL be accepted only when it resolves to a file inside the project root. Paths that escape the project root (traversal segments, absolute paths outside the root), bare package specifiers, and built-in module specifiers SHALL be rejected. Rejected entries SHALL be logged and skipped; they SHALL NOT be imported.

#### Scenario: Path inside the project root is accepted

- **WHEN** a configured `path` resolves to a file inside the project root
- **THEN** the module SHALL be imported and the named export resolved

#### Scenario: Path traversal is rejected

- **WHEN** a configured `path` contains traversal segments that resolve outside the project root
- **THEN** the entry SHALL be rejected and logged
- **THEN** the module SHALL NOT be imported

#### Scenario: Bare specifier is rejected

- **WHEN** a configured `path` is a bare package specifier or built-in module specifier
- **THEN** the entry SHALL be rejected and logged
- **THEN** the module SHALL NOT be imported

### Requirement: Graph compilation at startup

The system SHALL import and compile each configured graph at orchestrator startup. An exported LangGraph state graph SHALL be compiled before use; an exported already-compiled runnable SHALL be accepted as-is. When a graph cannot be loaded — module not found, named export missing, or compilation failure — the system SHALL log a warning and skip that graph. Startup SHALL NOT fail because of a single invalid graph entry.

#### Scenario: State graph export is compiled

- **WHEN** a configured entry points to a module exporting a LangGraph state graph
- **THEN** the graph SHALL be compiled and wrapped as a delegation target

#### Scenario: Compiled runnable export is accepted as-is

- **WHEN** a configured entry points to a module exporting an already-compiled runnable
- **THEN** the runnable SHALL be used directly without recompilation

#### Scenario: Missing export is skipped with a warning

- **WHEN** a configured entry's module does not export the named graph
- **THEN** a warning SHALL be logged
- **THEN** the entry SHALL be skipped and startup SHALL continue

#### Scenario: Compilation failure is skipped with a warning

- **WHEN** a configured graph fails to compile
- **THEN** a warning SHALL be logged
- **THEN** the entry SHALL be skipped and startup SHALL continue

### Requirement: Compiled subagent definitions

The system SHALL wrap each loaded graph as a compiled subagent definition carrying the entry's name, a description, the compiled runnable, and the optional `mode`. The description SHALL default to a generated string when not configured, and SHALL surface the entry's tool allowlist when one is configured. Compiled definitions SHALL be registered alongside declarative and async subagent definitions so the orchestrator can delegate to them.

#### Scenario: Definition shape

- **WHEN** a graph is loaded from a configured entry
- **THEN** a definition SHALL be produced with `name`, `description`, and `runnable`
- **THEN** the definition SHALL be passed to the orchestrator alongside the other subagent definitions

#### Scenario: Default description

- **WHEN** a configured entry omits `description`
- **THEN** the definition SHALL carry a generated description identifying it as a compiled graph subagent

#### Scenario: Tool allowlist is surfaced

- **WHEN** a configured entry specifies a `tools` allowlist
- **THEN** the definition's description SHALL surface the allowlisted tool names that exist in the built tool set
- **THEN** unknown tool names SHALL be logged and omitted

### Requirement: Tool filtering and permission scoping

The system SHALL scope each compiled subagent by its configured `tools` allowlist. Allowlist entries SHALL be validated against the built tool set; entries not present in the built tool set SHALL be logged and omitted from the surfaced tool list. When no allowlist is configured, the definition SHALL carry no tool restriction metadata.

#### Scenario: Allowlist validated against built tools

- **WHEN** a configured entry lists tools that are not in the built tool set
- **THEN** those names SHALL be logged and omitted from the definition's surfaced tool list

#### Scenario: No allowlist configured

- **WHEN** a configured entry omits `tools`
- **THEN** the definition SHALL carry no tool restriction metadata
