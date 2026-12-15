# Spec Delta

## MODIFIED Requirements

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
