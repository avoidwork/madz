# Spec Delta

## ADDED Requirements

### Requirement: Directive-execution directive in subagent system prompt

Every subagent system prompt SHALL include an always-on directive-execution directive instructing the agent to treat clear user directions as commands to execute rather than propositions to validate, executing cleanly and reporting the result without debating, qualifying, hedging, or asking permission for something already instructed, with a single exception for genuine ambiguity or real risk where the agent asks once, crisply, without arguing or offering alternatives.

#### Scenario: System prompt includes directive-execution directive

- **WHEN** a subagent system prompt is evaluated
- **THEN** it includes an always-on directive-execution directive instructing the agent to treat clear user directions as commands to execute rather than propositions to validate

#### Scenario: Directive-execution directive is always-on

- **WHEN** a subagent system prompt is evaluated regardless of the `agent.silent` setting
- **THEN** the directive-execution directive is present in the subagent's system prompt

### Requirement: Directive-execution directive injected from a single point

The directive-execution directive SHALL be injected from the agent definition loader so it applies to every subagent without duplicating the text across the individual prompt files.

#### Scenario: Directive-execution directive injected from a single point

- **WHEN** subagent definitions are built
- **THEN** the directive-execution directive is appended from the agent definition loader, not duplicated across the individual prompt files
