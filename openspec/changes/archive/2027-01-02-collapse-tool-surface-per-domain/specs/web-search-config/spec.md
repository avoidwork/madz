# web-search-config

## MODIFIED Requirements

### Requirement: Search tool description reflects supported engines

The system SHALL update the `web` domain tool's `search` action description to reflect the actual supported engines, including Tavily, Exa, Brave, and Firecrawl. The former `searchWeb` tool name SHALL NOT be registered.

#### Scenario: Tool description lists supported engines
- **WHEN** the `web` tool's `search` action description is inspected
- **THEN** it lists the implemented engines including Tavily, Exa, Brave, and Firecrawl and does not reference unimplemented engines

### Requirement: Search tool description reflects brave

The system SHALL update the `web` domain tool's `search` action description to list Brave as a supported engine.

#### Scenario: Tool description lists brave
- **WHEN** the `web` tool's `search` action description is inspected
- **THEN** it lists Brave among the implemented engines