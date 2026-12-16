# Spec Delta

## MODIFIED Requirements

### Requirement: Subagent Definition Framework

The system SHALL provide a framework for defining specialized subagents with focused tool access and system prompts. Each generated subagent definition SHALL also carry the eviction-aware filesystem middleware in its `middleware` array, because deepagents does not propagate the orchestrator's custom middleware to inline subagents. The framework SHALL also support async subagent definitions built from the `subAgentsAsync` config, which are passed to the orchestrator alongside sync definitions and separated by the presence of a `graphId`.

#### Scenario: Define a new subagent

- **WHEN** a developer creates a subagent definition with a name, system prompt, and tool filter
- **THEN** the subagent is registered and can be invoked by the orchestrator

#### Scenario: Subagent has focused tool access

- **WHEN** a subagent is invoked
- **THEN** only tools matching its classification are available in its context

#### Scenario: Subagent definition carries the filesystem middleware replacement

- **WHEN** subagent definitions are generated
- **THEN** each definition's `middleware` array includes an entry named `"FilesystemMiddleware"` built with the config-derived eviction ceiling, so the subagent does not fall back to the library default

#### Scenario: Async subagent definitions are built from config

- **WHEN** `subAgentsAsync` config contains an entry for an agent
- **THEN** an async subagent definition is produced with that agent's name and `graphId`
- **THEN** the async definition is passed to the orchestrator alongside the sync definitions
