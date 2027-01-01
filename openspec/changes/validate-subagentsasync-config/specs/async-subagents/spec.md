# Spec Delta

## MODIFIED Requirements

### Requirement: Async subagent definitions

The system SHALL build async subagent definitions from the `subAgentsAsync` config. Each definition SHALL carry the agent name, description, `graphId`, and any configured `url`, `headers`, `notifyParent`, or `mode`. Async definitions SHALL be passed to the orchestrator alongside sync definitions, and the orchestrator SHALL separate them by the presence of `graphId`. Definitions SHALL be built only from entries that pass startup validation — invalid entries are excluded before definition construction.

#### Scenario: Definitions built from validated entries only
- **WHEN** `subAgentsAsync` contains entries that pass and fail startup validation
- **THEN** async subagent definitions SHALL be created only for the entries that passed validation