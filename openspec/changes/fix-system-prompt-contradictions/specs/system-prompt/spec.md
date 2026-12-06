# Spec Delta

## MODIFIED Requirements

### Requirement: Tool output fallback directive
The `SYSTEM_PROMPT.md` SHALL include a fallback directive instructing tools to save their outputs to the directory named by the `memory.toolsDir` config key when a tool does not handle the concern itself. The directive SHALL name the config key as the authoritative destination rather than asserting a literal path.

#### Scenario: Fallback directive present
- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a directive stating tool outputs should be saved to the `memory.toolsDir` directory when a tool does not handle the concern itself

#### Scenario: Directive names the config key
- **WHEN** the fallback directive is read
- **THEN** it names `memory.toolsDir` as the authoritative destination, and any literal path it mentions is identified as the default rather than the value

#### Scenario: Directive holds under a non-default value
- **WHEN** `memory.toolsDir` is configured to a value other than the schema default
- **THEN** the directive still reads correctly and points at the configured directory