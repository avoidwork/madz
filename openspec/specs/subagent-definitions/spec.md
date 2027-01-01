# subagent-definitions Specification

## Purpose
Framework for defining specialized subagents with focused tool access and system prompts. Enables the deepagents library to route tasks to domain-specific agents.

## Requirements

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

### Requirement: Subagent System Prompt
Each subagent SHALL have a system prompt that defines its role, capabilities, and output format. Each subagent system prompt SHALL include an explicit target audience, a success definition (what "done" looks like), a knowledge cutoff with graceful-degradation rules, and proactive clarification/error-fallback behavior. Each subagent system prompt SHALL include a silent-mode directive instructing the agent to remain silent during tool execution, matching the orchestrator's silent-mode behavior. The directive SHALL be injected conditionally via a `<!-- SILENT_MODE_INSTRUCTION -->` token in each prompt file, replaced by the loader with the directive when `agent.silent` is enabled and stripped entirely when it is disabled, mirroring the orchestrator's `<!-- RULE_31_INSTRUCTION -->` token replacement in `src/memory/prompts.js`. Each subagent system prompt SHALL also include an always-on scope-discipline directive instructing the agent to stay anchored to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated, injected from the agent definition loader so it applies to every subagent without duplicating the text across the individual prompt files. Each subagent system prompt SHALL also include an always-on network-egress directive instructing the agent that the `restrictedProcess` tool denies network egress by default and that commands calling `gh` or any network service must be executed with `network: true` passed, injected unconditionally from the agent definition loader via a `<!-- NETWORK_EGRESS_INSTRUCTION -->` token in each prompt file so it applies to every subagent without duplicating the text across the individual prompt files. When a subagent's prompt file fails to load, the system SHALL surface the failure at `warn` level (or fail fast) so the operator is aware the agent is running without its system prompt.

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

#### Scenario: Network-egress directive injected into every subagent prompt

- **WHEN** a subagent definition is created from its prompt file
- **THEN** the subagent's system prompt includes the network-egress directive instructing it to pass `network: true` to the `restrictedProcess` tool for commands that call `gh` or any network service

#### Scenario: Network-egress token stripped from every subagent prompt

- **WHEN** a subagent definition is created from its prompt file
- **THEN** the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token is replaced by the network-egress directive and no literal token remains in the system prompt

### Requirement: Subagent Validation
The system SHALL validate subagent definitions before registration.

#### Scenario: Invalid definition is rejected
- **WHEN** a subagent definition is missing required fields (name, system prompt)
- **THEN** the system rejects the definition and logs an error

#### Scenario: Valid definition is accepted
- **WHEN** a subagent definition includes all required fields
- **THEN** the system accepts and registers the definition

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

### Requirement: Analytical subagents carry a typed response format

Analytical subagent definitions (`security-audit`, `code-review`, `performance`, `testing`, `debug`) SHALL carry a `responseFormat` structured-output schema so the subagent's final result is a schema-validated object rather than free-text prose. Each schema SHALL be domain-appropriate to the subagent's deliverable.

#### Scenario: Analytical subagent definition carries a response format

- **WHEN** subagent definitions are generated
- **THEN** each of the five analytical subagent definitions carries a `responseFormat` structured-output schema
- **THEN** the schema parses a representative structured payload for that subagent's domain

### Requirement: Response schemas carry a summary field

Each analytical subagent's response schema SHALL include a required `summary` string field so the subagent can always convey narrative context alongside the structured data.

#### Scenario: Schema requires a summary

- **WHEN** a representative payload without a `summary` field is validated against an analytical subagent's schema
- **THEN** validation fails

#### Scenario: Schema accepts a payload with a summary

- **WHEN** a representative structured payload including a `summary` string is validated against an analytical subagent's schema
- **THEN** validation succeeds

#### Scenario: Non-analytical subagent definition omits the response format

- **WHEN** subagent definitions are generated
- **THEN** definitions for the remaining subagents (`coding`, `search`, `research`, `documentation`, `textEditor`, `seoAnalyst`, `translator`) do not carry a `responseFormat` key

### Requirement: Response format passthrough to the orchestrator

Subagent definitions generated by the framework SHALL pass each agent's `responseFormat` through to the subagent spec consumed by the orchestrator, so the compiled subagent produces schema-validated structured results.

#### Scenario: Response format survives definition generation

- **WHEN** subagent definitions are generated from the agent configuration
- **THEN** each analytical subagent's definition carries the same `responseFormat` schema defined for that agent
- **THEN** the definitions are passed to the orchestrator's subagent list unchanged with respect to `responseFormat`

### Requirement: Invalid response formats are rejected

A subagent definition whose `responseFormat` is not a valid structured-output schema SHALL be rejected at definition-build time with a descriptive error, rather than silently degrading to an untyped free-text result.

#### Scenario: Invalid schema is rejected

- **WHEN** a subagent definition is built with a `responseFormat` that is not a valid schema or structured-output strategy
- **THEN** definition generation fails with an error identifying the offending agent
- **THEN** no subagent definition with an invalid `responseFormat` is passed to the orchestrator
