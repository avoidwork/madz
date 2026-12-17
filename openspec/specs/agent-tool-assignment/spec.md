# agent-tool-assignment Specification

## Purpose
TBD - created by archiving change classify-assign-tools-skills-orchestrator-subagents. Update Purpose after archive.

## Requirements

### Requirement: Orchestrator SHALL have minimal tool set for coordination
The orchestrator agent SHALL only receive tools necessary for its coordination role: delegation, routing, and synthesis. It SHALL NOT receive execution tools (terminal, code editing, file operations).

#### Scenario: Orchestrator lacks execution tools
- **WHEN** the orchestrator is created
- **THEN** tools like `terminal`, `process`, `executeCode`, and `todo` are NOT available to the orchestrator

#### Scenario: Orchestrator has coordination tools
- **WHEN** the orchestrator is created
- **THEN** tools like `clarify`, `sessionSearch`, and `agents` are available to the orchestrator

### Requirement: Subagents SHALL have execution tools for task completion
Subagent agents SHALL receive tools necessary for their execution role: file operations, code editing, terminal access, and task management. Each subagent SHALL be assigned the tools required by its documented role, including the base toolset (`file`, `clarify`, `date`, `memory`, `todo`, `discovery`) for the `textEditor`, `seoAnalyst`, and `translator` agents; `web` for the `seoAnalyst` agent; and `process` and `git` for the `testing` and `security-audit` agents. The `performance` agent SHALL NOT receive the `calendar` tool.

#### Scenario: Coding subagent has execution tools
- **WHEN** the coding subagent is created
- **THEN** tools like `terminal`, `process`, `todo`, `executeCode`, and `web` tools are available

#### Scenario: textEditor subagent has base toolset
- **WHEN** the textEditor subagent is created
- **THEN** the `file`, `clarify`, `date`, `memory`, `todo`, and `discovery` tools are available

#### Scenario: seoAnalyst subagent has base toolset and web
- **WHEN** the seoAnalyst subagent is created
- **THEN** the `file`, `clarify`, `date`, `memory`, `todo`, `discovery`, and `web` tools are available

#### Scenario: translator subagent has base toolset
- **WHEN** the translator subagent is created
- **THEN** the `file`, `clarify`, `date`, `memory`, `todo`, and `discovery` tools are available

#### Scenario: testing subagent has process and git
- **WHEN** the testing subagent is created
- **THEN** the `process` and `git` tools are available

#### Scenario: security-audit subagent has process and git
- **WHEN** the security-audit subagent is created
- **THEN** the `process` and `git` tools are available

#### Scenario: performance subagent lacks calendar
- **WHEN** the performance subagent is created
- **THEN** the `calendar` tool is NOT available

### Requirement: Shared tools SHALL be available to both agents
Tools classified as `shared` SHALL be available to both the orchestrator and subagents.

#### Scenario: Shared tool availability
- **WHEN** a tool is classified as `shared`
- **THEN** it is available to both the orchestrator and all subagents

### Requirement: Tool assignment SHALL be configurable per agent type
The tool assignment system SHALL support adding new agent types with custom tool sets without modifying the core classification logic.

#### Scenario: Adding a new agent type
- **WHEN** a new subagent type is added to `deepAgents.js`
- **THEN** it can receive a custom tool set by specifying the appropriate classification filter
