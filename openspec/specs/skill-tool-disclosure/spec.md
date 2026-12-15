# skill-tool-disclosure Specification

## Purpose

Discloses and gates the tools a skill declares via its `include_tools` frontmatter, so a skill can hand off to the tools it needs at call time.

## Requirements

### Requirement: Skill tool load surfaces declared tools
The system SHALL surface the tools declared by a skill's `metadata.include_tools` frontmatter on the `skill` tool's `load` action result.

#### Scenario: Skill with declared tools is loaded
- **WHEN** the `skill` tool's `load` action is invoked for a skill whose frontmatter declares `metadata.include_tools`
- **THEN** the returned load result SHALL include the declared tool list

#### Scenario: Skill without declared tools is loaded
- **WHEN** the `skill` tool's `load` action is invoked for a skill whose frontmatter does not declare `include_tools`
- **THEN** the returned load result SHALL include an empty tool list

### Requirement: SkillsMiddleware discloses and gates declared tools
The system SHALL, in `SkillsMiddleware`, track skill loads and disclose the declared tools to the next model call, gating them at call time via `wrapToolCall`.

#### Scenario: Skill load triggers disclosure
- **WHEN** a skill declaring `include_tools` is loaded via the `skill` tool's `load` action
- **THEN** the next model call SHALL include the declared tools in the disclosure and gate them at call time

#### Scenario: No skill loaded results in no disclosure
- **WHEN** no skill declaring `include_tools` has been loaded
- **THEN** the model call SHALL NOT include a tool disclosure

### Requirement: Disclosure trigger keys off skill load action
The system SHALL key the disclosure trigger off `skill({ action: "load" })` calls rather than `read_file` tool calls.

#### Scenario: Skill loaded via skill tool triggers disclosure
- **WHEN** a skill is loaded via the `skill` tool's `load` action
- **THEN** the disclosure trigger fires even though no `read_file` call was made

### Requirement: Pinned skills and beforeModel reload
The system SHALL support `pinnedSkills` and a `beforeModel` reload path for skill tool disclosure.

#### Scenario: Pinned skills are disclosed
- **WHEN** a skill is pinned via `pinnedSkills`
- **THEN** its declared tools are disclosed to the model call

#### Scenario: beforeModel reloads skill tools
- **WHEN** the `beforeModel` hook runs
- **THEN** the declared tools are reloaded and disclosed
