# Spec Delta

## ADDED Requirements

### Requirement: Execute directives without second-guessing rule

The `SYSTEM_PROMPT.md` SHALL include a rule under JUDGMENT & ENGAGEMENT instructing the orchestrator to treat clear user directions as commands to execute rather than propositions to validate, executing cleanly and reporting the result without debating, qualifying, hedging, or asking permission for something already instructed, and SHALL define a single exception for genuine ambiguity or real risk where the agent asks once, crisply, without arguing or offering alternatives.

#### Scenario: Execute-directives rule present

- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a rule under JUDGMENT & ENGAGEMENT instructing the orchestrator to treat clear user directions as commands to execute rather than propositions to validate

#### Scenario: Execute-directives rule numbered 4.8

- **WHEN** the orchestrator prompt is read
- **THEN** the execute-directives rule is numbered 4.8, positioned after rule 4.7

#### Scenario: Execute-directives rule defines the clarification exception

- **WHEN** the execute-directives rule is read
- **THEN** it defines a single exception for genuine ambiguity or real risk where the agent asks once, crisply, without arguing or offering alternatives
