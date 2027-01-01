# subagent-definitions Specification

## MODIFIED Requirements

### Requirement: Subagent Definition Framework

The system SHALL provide a framework for defining specialized subagents with focused tool access and system prompts. Each generated subagent definition SHALL also carry the eviction-aware filesystem middleware in its `middleware` array, because deepagents does not propagate the orchestrator's custom middleware to inline subagents. Each generated subagent definition SHALL also carry the skills middleware in its `middleware` array, so the subagent is directed to the `skill` tool rather than falling back to reading `SKILL.md` from disk. The framework SHALL also support async subagent definitions built from the `subAgentsAsync` config, which are passed to the orchestrator alongside sync definitions and separated by the presence of a `graphId`. The framework SHALL also support compiled-graph subagent definitions built from the `compiledGraphs` config, which wrap pre-compiled LangGraph runnables and are passed to the orchestrator alongside sync and async definitions.

#### Scenario: Define a new subagent

- **WHEN** a developer creates a subagent definition with a name, system prompt, and tool filter
- **THEN** the subagent is registered and can be invoked by the orchestrator

#### Scenario: Subagent has focused tool access

- **WHEN** a subagent is invoked
- **THEN** only tools matching its classification are available in its context

#### Scenario: Subagent definition carries the filesystem middleware replacement

- **WHEN** subagent definitions are generated
- **THEN** each definition's `middleware` array includes an entry named `"FilesystemMiddleware"` built with the config-derived eviction ceiling, so the subagent does not fall back to the library default

#### Scenario: Subagent definition carries the skills middleware

- **WHEN** subagent definitions are generated and skills are configured
- **THEN** each definition's `middleware` array includes an entry named `"SkillsMiddleware"` that directs the subagent to the `skill` tool, so the subagent does not fall back to reading `SKILL.md` from disk

#### Scenario: Subagent skills middleware resolves the subagent's own tools

- **WHEN** a subagent definition's skills middleware is built
- **THEN** it is wired with that subagent's own filtered tool set, so `include_tools` disclosure resolves against the tools the subagent actually carries

#### Scenario: Subagent definition carries exactly one skills middleware

- **WHEN** subagent definitions are generated
- **THEN** each definition's `middleware` array contains exactly one `"SkillsMiddleware"` entry, so the skills prompt is not injected twice

#### Scenario: Async subagent definitions are built from config

- **WHEN** `subAgentsAsync` config contains an entry for an agent
- **THEN** an async subagent definition is produced with that agent's name and `graphId`
- **THEN** the async definition is passed to the orchestrator alongside the sync definitions

#### Scenario: Compiled-graph definitions are built from config

- **WHEN** `compiledGraphs` config contains an entry for a graph
- **THEN** a compiled subagent definition is produced wrapping the loaded graph runnable
- **THEN** the compiled definition is passed to the orchestrator alongside the sync and async definitions