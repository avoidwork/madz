# Spec Delta

## MODIFIED Requirements

### Requirement: Subagent Definition Framework

The system SHALL provide a framework for defining specialized subagents with focused tool access and system prompts. Each generated subagent definition SHALL also carry the eviction-aware filesystem middleware in its `middleware` array, because deepagents does not propagate the orchestrator's custom middleware to inline subagents. Each generated subagent definition SHALL also carry the skills middleware in its `middleware` array, so the subagent is directed to the `skill` tool rather than falling back to reading `SKILL.md` from disk. The framework SHALL also support async subagent definitions built from the `subAgentsAsync` config, which are passed to the orchestrator alongside sync definitions and separated by the presence of a `graphId`. Each subagent definition SHALL support an optional `responseFormat` field containing a Zod schema that constrains the subagent's final output. When `responseFormat` is present, the subagent construction pipeline SHALL attach the schema to the subagent's execution context for post-execution validation.

#### Scenario: Subagent definition with responseFormat
- **WHEN** a subagent definition in config.yaml includes a `responseFormat` field
- **THEN** the constructed subagent carries the Zod schema in its execution context

#### Scenario: Subagent definition without responseFormat
- **WHEN** a subagent definition in config.yaml does not include a `responseFormat` field
- **THEN** the constructed subagent has no validation schema attached and behaves as before