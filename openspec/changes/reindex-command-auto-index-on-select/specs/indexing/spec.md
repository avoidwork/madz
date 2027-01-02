# Spec Delta

## ADDED Requirements

### Requirement: Reindex can be triggered by user command or project selection

The system SHALL allow reindexing to be triggered by a user command and by project selection, in addition to the existing `code` tool `index` action.

#### Scenario: Reindex via user command

- **WHEN** the user runs the `/reindex` command
- **THEN** the system reindexes the active project's vector index

#### Scenario: Reindex on project selection

- **WHEN** the user selects a project and `vector.autoIndexOnSelect` is enabled
- **THEN** the system reindexes the selected project's vector index
