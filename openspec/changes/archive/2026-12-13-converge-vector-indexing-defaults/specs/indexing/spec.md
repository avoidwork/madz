# indexing Specification

## ADDED Requirements

### Requirement: Indexer uses the canonical default file filters

The system SHALL use the canonical `DEFAULT_INCLUDE` and `DEFAULT_EXCLUDE` constants from `src/vector/fileFilters.js` as the default include and exclude patterns for vector indexing, applied consistently across all indexing entry points so the same project indexes identically regardless of path. Explicit per-project overrides SHALL take precedence over these defaults.

#### Scenario: Default exclude list is applied consistently

- **WHEN** a project is indexed via the CLI path or the tool path without explicit include/exclude overrides
- **THEN** both paths apply the same canonical default exclude list
- **AND** the same set of files is indexed in both cases

#### Scenario: Explicit overrides take precedence

- **WHEN** a project config specifies explicit include/exclude patterns
- **THEN** those explicit patterns are used instead of the defaults
- **AND** the defaults do not override the explicit configuration
