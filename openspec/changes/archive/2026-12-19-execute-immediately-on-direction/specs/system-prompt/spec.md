# Spec Delta

## ADDED Requirements

### Requirement: Execute immediately on direction directive

The `SYSTEM_PROMPT.md` SHALL include a numbered directive instructing the agent to execute immediately on direction — to act on a clear directive without over-deliberating or looping. The directive SHALL carry numerical placement consistent with the rest of the prompt's numbered rules and SHALL NOT float as an unnumbered paragraph.

#### Scenario: Directive present in system prompt

- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a directive instructing the agent to execute immediately on a clear directive without over-deliberating or looping

#### Scenario: Directive is a numbered rule

- **WHEN** the directive is read
- **THEN** it is a numbered rule with numerical placement consistent with the rest of the prompt's numbered rules, not a floating unnumbered paragraph

#### Scenario: Directive instructs immediate execution

- **WHEN** the directive is read
- **THEN** it instructs the agent to act immediately and decisively on a clear directive, without excessive reasoning or repeated confirmation
