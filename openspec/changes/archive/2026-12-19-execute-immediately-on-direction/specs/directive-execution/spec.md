# Spec Delta

## ADDED Requirements

### Requirement: Execute immediately on direction

The orchestrator system prompt SHALL include a numbered directive instructing the agent to execute immediately on a clear directive from the user — acting decisively without over-deliberating or looping. The directive SHALL carry numerical placement consistent with the prompt's existing numbered rules, and SHALL be plain static text.

#### Scenario: Clear directive is executed immediately

- **WHEN** the user gives a clear, unambiguous directive
- **THEN** the agent executes it immediately and decisively, without over-deliberating or looping

#### Scenario: Directive carries numerical placement

- **WHEN** the directive is present in the system prompt
- **THEN** it is a numbered rule consistent with the prompt's existing numbered structure, not an unnumbered paragraph
