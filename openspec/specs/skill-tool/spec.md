# skill-tool Specification

## Purpose
TBD - created by archiving change skill-tool. Update Purpose after archive.

## Requirements

### Requirement: Skill tool loads SKILL.md body
The system SHALL provide a `skill` tool that takes a skill name and returns the full SKILL.md body for that skill. The body is loaded from the registry's stored body path via `SkillRegistry.getSkillBody(name)`. When the skill is unknown or has no body path, the tool SHALL return a clear error message. The tool SHALL also surface the skill's declared `include_tools` from frontmatter metadata on the load result.

#### Scenario: Skill tool returns the body for a registered skill
- **WHEN** the `skill` tool is called with the name of a registered skill
- **THEN** the tool returns the full SKILL.md body for that skill

#### Scenario: Skill tool errors on an unknown skill
- **WHEN** the `skill` tool is called with a name that is not registered
- **THEN** the tool returns a clear error indicating the skill was not found

#### Scenario: Skill tool errors on a skill with no body path
- **WHEN** the `skill` tool is called with a registered skill that has no stored body path
- **THEN** the tool returns a clear error indicating the body could not be loaded

#### Scenario: Skill tool surfaces include_tools
- **WHEN** the `skill` tool loads a skill whose frontmatter declares `include_tools`
- **THEN** the load result SHALL include the declared tool list

### Requirement: Skill tool returns supporting-file inventory

The system SHALL return, alongside the body, a sampled inventory of the skill's supporting files (under scripts/, references/, and assets/), excluding SKILL.md. The file list SHALL be capped at approximately 10 entries to avoid context bloat.

#### Scenario: Skill tool lists supporting files

- **WHEN** the `skill` tool is called for a skill that has a scripts/ directory
- **THEN** the tool returns a `files` array containing the supporting-file paths

#### Scenario: Skill tool caps the file list

- **WHEN** a skill has more than 10 supporting files
- **THEN** the tool returns at most 10 entries in the `files` array

### Requirement: Skill tool is universal

The system SHALL make the `skill` tool available to the orchestrator and all subagents. It SHALL be registered in `ORCHESTRATOR_TOOLS`, `TOOL_PERMISSIONS`, `TOOLS`, and `TOOL_CLASSIFICATIONS` for all 12 agent types.

#### Scenario: Skill tool is available to the orchestrator

- **WHEN** the orchestrator is built
- **THEN** the `skill` tool is present in the orchestrator's tool set

#### Scenario: Skill tool is available to every subagent

- **WHEN** subagent definitions are built
- **THEN** the `skill` tool is present in every subagent's tool set via `getToolsForAgentTypes`

### Requirement: Skill tool is read-only

The system SHALL gate the `skill` tool with `filesystem:read` permission only. It SHALL NOT introduce a per-skill permission or approval system.

#### Scenario: Skill tool requires filesystem read

- **WHEN** the `skill` tool is registered
- **THEN** it is gated by `filesystem:read` permission only

### Requirement: Remove skills-directory stopgap message

The system SHALL remove the "Skills are in your skills/ directory." suffix from the two `pendingSilentMessageRef` strings in `src/tui/app.js` (the project-selection and clear-project notifications).

#### Scenario: Project selection omits the stopgap

- **WHEN** a project is selected in the TUI
- **THEN** the silent notification reads `We are working in projects/<name>.` without the skills-directory suffix

#### Scenario: Clear-project omits the stopgap

- **WHEN** the active project is cleared in the TUI
- **THEN** the silent notification reads `We are now working in madz root directory.` without the skills-directory suffix

### Requirement: Skill tool is used for skill loading

The system SHALL direct the agent to the `skill` tool when a skill matches, rather than instructing it to `read_file` the SKILL.md path. The skill-loading prompt injected into the system message SHALL reference the `skill` tool and SHALL NOT instruct the agent to `read_file` the skill's SKILL.md.

#### Scenario: Skill-loading prompt directs the agent to the skill tool

- **WHEN** the agent is constructed with skills configured
- **THEN** the injected skill-loading prompt references the `skill` tool and does not instruct the agent to `read_file` the SKILL.md path

#### Scenario: Skill-loading prompt lists skills from the registry

- **WHEN** the agent is constructed with skills configured
- **THEN** the injected prompt lists the discovered skills (name + description) from the skill registry

#### Scenario: Replacement middleware displaces the library default

- **WHEN** the orchestrator is built
- **THEN** the middleware named `SkillsMiddleware` is the madz-owned replacement, not the library's auto-created instance
