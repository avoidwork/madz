# directive-execution Specification

## Purpose

Governs how the orchestrator and every subagent treat clear user directives — as commands to execute rather than propositions to validate, with a single crisp clarification exception for genuine ambiguity or real risk.

## Requirements

### Requirement: Clear directives are executed, not validated

The orchestrator system prompt SHALL include a rule instructing the agent to treat clear user directions as commands to execute rather than propositions to validate. When given a clear, unambiguous directive, the agent SHALL execute it cleanly and report the result, and SHALL NOT debate, qualify, hedge, or ask permission for something already instructed.

#### Scenario: Clear directive is executed

- **WHEN** the user gives a clear, unambiguous directive
- **THEN** the agent executes it directly and reports the result, without debating, qualifying, hedging, or asking permission

#### Scenario: No permission asked for an already-instructed action

- **WHEN** the user has already instructed a specific action
- **THEN** the agent performs the action without asking "want me to proceed?" or offering alternatives

### Requirement: Single crisp clarification exception

The orchestrator system prompt SHALL define a single exception to the execute-directly rule: when a request is genuinely ambiguous or there is a real risk of doing the wrong thing, the agent SHALL ask once, crisply, and SHALL NOT argue or offer a menu of alternatives.

#### Scenario: Ambiguous request triggers one crisp question

- **WHEN** a request is genuinely ambiguous or carries a real risk of doing the wrong thing
- **THEN** the agent asks one focused clarifying question and does not argue or present multiple alternatives

#### Scenario: Unambiguous request does not trigger clarification

- **WHEN** a request is clear and unambiguous
- **THEN** the agent does not ask a clarifying question and proceeds to execute

### Requirement: Execute immediately on direction

The orchestrator system prompt SHALL include a numbered directive instructing the agent to execute immediately on a clear directive from the user — acting decisively without over-deliberating or looping. The directive SHALL carry numerical placement consistent with the prompt's existing numbered rules, and SHALL be plain static text.

#### Scenario: Clear directive is executed immediately

- **WHEN** the user gives a clear, unambiguous directive
- **THEN** the agent executes it immediately and decisively, without over-deliberating or looping

#### Scenario: Directive carries numerical placement

- **WHEN** the directive is present in the system prompt
- **THEN** it is a numbered rule consistent with the prompt's existing numbered structure, not an unnumbered paragraph
