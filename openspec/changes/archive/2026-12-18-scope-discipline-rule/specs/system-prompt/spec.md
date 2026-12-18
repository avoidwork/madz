# Spec Delta

## ADDED Requirements

### Requirement: Stay on task rule

The `SYSTEM_PROMPT.md` SHALL include a rule under JUDGMENT & ENGAGEMENT instructing the orchestrator to anchor every action to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated.

#### Scenario: Stay on task rule present

- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a rule under JUDGMENT & ENGAGEMENT instructing the orchestrator to anchor every action to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated

#### Scenario: Stay on task rule numbered 4.6

- **WHEN** the orchestrator prompt is read
- **THEN** the stay-on-task rule is numbered 4.6, positioned between rule 4.5 and rule 4.7
