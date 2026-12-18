# Spec Delta

## MODIFIED Requirements

### Requirement: Subagent System Prompt

Each subagent SHALL have a system prompt that defines its role, capabilities, and output format. Each subagent system prompt SHALL include an explicit target audience, a success definition (what "done" looks like), a knowledge cutoff with graceful-degradation rules, and proactive clarification/error-fallback behavior. Each subagent system prompt SHALL include a silent-mode directive instructing the agent to remain silent during tool execution, matching the orchestrator's silent-mode behavior. The directive SHALL be injected conditionally via a `<!-- SILENT_MODE_INSTRUCTION -->` token in each prompt file, replaced by the loader with the directive when `agent.silent` is enabled and stripped entirely when it is disabled, mirroring the orchestrator's `<!-- RULE_31_INSTRUCTION -->` token replacement in `src/memory/prompts.js`. Each subagent system prompt SHALL also include an always-on scope-discipline directive instructing the agent to stay anchored to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated, injected from the agent definition loader so it applies to every subagent without duplicating the text across the individual prompt files. When a subagent's prompt file fails to load, the system SHALL surface the failure at `warn` level (or fail fast) so the operator is aware the agent is running without its system prompt.

#### Scenario: System prompt is loaded

- **WHEN** a subagent is created
- **THEN** its system prompt is loaded and used when invoking the agent

#### Scenario: Output format is defined

- **WHEN** a subagent definition includes an output format
- **THEN** the agent structures its output according to the format

#### Scenario: System prompt defines audience and success metrics

- **WHEN** a subagent system prompt is evaluated
- **THEN** it includes an explicit target audience line and a success definition describing what a completed task looks like

#### Scenario: System prompt defines knowledge cutoff and degradation rules

- **WHEN** a subagent system prompt is evaluated
- **THEN** it includes a knowledge-cutoff line and graceful-degradation rules that instruct the agent to state assumptions and never fabricate when uncertain

#### Scenario: System prompt defines clarification and error-fallback behavior

- **WHEN** a subagent system prompt is evaluated
- **THEN** it includes a proactive clarification rule (ask when input is ambiguous) and an error-fallback behavior (report rather than loop on tool failures)

#### Scenario: System prompt includes silent-mode directive

- **WHEN** `agent.silent` is enabled and a subagent system prompt is evaluated
- **THEN** the `<!-- SILENT_MODE_INSTRUCTION -->` token is replaced with the silent-mode directive instructing the agent to remain silent while working, invoke tools without accompanying text, and speak only in its final response

#### Scenario: Silent-mode directive is omitted when silent is disabled

- **WHEN** `agent.silent` is disabled and a subagent system prompt is evaluated
- **THEN** the `<!-- SILENT_MODE_INSTRUCTION -->` token is stripped entirely, leaving no directive and no token in the returned prompt

#### Scenario: System prompt includes scope-discipline directive

- **WHEN** a subagent system prompt is evaluated
- **THEN** it includes an always-on scope-discipline directive instructing the agent to stay anchored to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated

#### Scenario: Scope-discipline directive is always-on

- **WHEN** a subagent system prompt is evaluated regardless of the `agent.silent` setting
- **THEN** the scope-discipline directive is present in the subagent's system prompt

#### Scenario: Scope-discipline directive injected from a single point

- **WHEN** subagent definitions are built
- **THEN** the scope-discipline directive is appended from the agent definition loader, not duplicated across the individual prompt files

#### Scenario: Prompt file load failure is surfaced

- **WHEN** a subagent's prompt file is missing or unreadable
- **THEN** the system logs a warning at `warn` level (or throws) identifying the affected agent, rather than silently degrading at `debug` level
