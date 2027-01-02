# skill-tool

## MODIFIED Requirements

### Requirement: Skill tool is universal

The system SHALL make the `skill` tool available to the orchestrator and all subagents. It SHALL be registered in `ORCHESTRATOR_TOOLS`, `TOOL_PERMISSIONS`, `TOOLS`, and `TOOL_CLASSIFICATIONS` for all 12 agent types. The tool SHALL be the single registered name for the skills domain; the former `createSkill` tool name SHALL NOT be registered.

#### Scenario: Skill tool is available to the orchestrator
- **WHEN** the orchestrator is built
- **THEN** the `skill` tool is present in the orchestrator's tool set

#### Scenario: Skill tool is available to every subagent
- **WHEN** subagent definitions are built
- **THEN** the `skill` tool is present in every subagent's tool set via `getToolsForAgentTypes`

#### Scenario: Only one skills-domain tool is registered
- **WHEN** the tool registry is built
- **THEN** the `skill` tool is registered and no separate skill-creation tool name is registered

### Requirement: Skill tool is read-only

The system SHALL gate the `skill` tool with `filesystem:read` permission only. It SHALL NOT introduce a per-skill permission or approval system. The `create` action SHALL be additionally gated at runtime on `filesystem:write`, so the tool's registration is not widened by the merge.

#### Scenario: Skill tool requires filesystem read
- **WHEN** the `skill` tool is registered
- **THEN** it is gated by `filesystem:read` permission only

#### Scenario: Create action is rejected without write permission
- **WHEN** the `skill` tool is invoked with `action: create` in a session without `filesystem:write`
- **THEN** the system returns a structured error naming `filesystem:write` and creates no skill directory

#### Scenario: Load action works without write permission
- **WHEN** the `skill` tool is invoked with `action: load` in a session with only `filesystem:read` enabled
- **THEN** the system loads the skill normally

## ADDED Requirements

### Requirement: Skill tool dispatches on an action enum

The `skill` tool SHALL expose skill loading and skill creation as the `load` and `create` actions of a single tool, dispatching on an `action` enum.

#### Scenario: Load a skill by name
- **WHEN** the `skill` tool is invoked with `action: load` and a registered skill name
- **THEN** the system returns that skill's SKILL.md body and supporting-file inventory

#### Scenario: Create a skill
- **WHEN** the `skill` tool is invoked with `action: create` and valid skill metadata in a session with `filesystem:write`
- **THEN** the system validates the metadata and writes the skill

#### Scenario: Unknown action is rejected
- **WHEN** the `skill` tool is invoked with an `action` value outside its enum
- **THEN** the system returns a structured error identifying the invalid action