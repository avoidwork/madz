# openai-provider-credentials Spec Delta

## MODIFIED Requirements

### Requirement: Existing credential paths are preserved

The system SHALL NOT change the credential behavior of the Copilot or Azure paths.

#### Scenario: RTE late injection
- **WHEN** RTE late injection is active and apiKey is absent
- **THEN** the existing `rte-late-injection` placeholder behavior is unchanged

#### Scenario: Copilot provider
- **WHEN** the provider type is `github-copilot`
- **THEN** the Copilot placeholder and custom fetch behavior is unchanged