# scope-discipline Specification

## Purpose

Keeps the orchestrator and every subagent anchored to the original instruction, redirecting back when a search, read, or trace leads somewhere unrelated.

## Requirements

### Requirement: Orchestrator stays on task

The orchestrator system prompt SHALL include a rule instructing the orchestrator to anchor every action to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated.

#### Scenario: Rule present in orchestrator prompt

- **WHEN** `prompts/SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a rule under JUDGMENT & ENGAGEMENT instructing the orchestrator to anchor every action to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated

#### Scenario: Rule numbered 4.6

- **WHEN** the orchestrator prompt is read
- **THEN** the stay-on-task rule is numbered 4.6, positioned between rule 4.5 and rule 4.7

### Requirement: Subagents carry the scope-discipline directive

Every subagent system prompt SHALL include an always-on scope-discipline directive instructing the subagent to stay anchored to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated. The directive SHALL be injected from a single point in the agent definition loader, so it applies to every subagent without duplicating the text across the individual prompt files.

#### Scenario: Directive present in every subagent prompt

- **WHEN** subagent definitions are built
- **THEN** every subagent's system prompt contains the scope-discipline directive text

#### Scenario: Directive is always-on

- **WHEN** a subagent definition is built regardless of the `agent.silent` setting
- **THEN** the scope-discipline directive is present in the subagent's system prompt

#### Scenario: Directive injected from a single point

- **WHEN** subagent definitions are built
- **THEN** the scope-discipline directive is appended from the agent definition loader, not duplicated across the individual prompt files
