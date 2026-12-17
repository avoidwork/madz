# Spec Delta

## MODIFIED Requirements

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
