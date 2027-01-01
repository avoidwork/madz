# skill-tool-permissions Specification

## Purpose

Enforces the agent's declarative sandbox capability permissions on tools disclosed by skills via `include_tools`, so a skill-declared tool cannot bypass a denied permission the way a built-in tool cannot.

## Requirements

### Requirement: Skill tools are checked against sandbox permissions

The system SHALL check a disclosed skill tool's required permissions against the agent's enabled sandbox permission list before invoking it, and SHALL refuse the invocation when any required permission is not enabled.

#### Scenario: Denied permission refuses the tool

- **GIVEN** the enabled permission list does not include a permission the disclosed skill tool requires
- **WHEN** the skill tool is invoked
- **THEN** the tool SHALL NOT run and the invocation SHALL be refused with an error naming the tool and the missing permission

#### Scenario: Granted permission allows the tool

- **GIVEN** the enabled permission list includes every permission the disclosed skill tool requires
- **WHEN** the skill tool is invoked
- **THEN** the tool SHALL run normally

#### Scenario: All of multiple required permissions must be granted

- **GIVEN** a disclosed skill tool requires more than one permission
- **WHEN** the enabled permission list includes only some of them
- **THEN** the invocation SHALL be refused

### Requirement: Empty permission list allows all skill tools

The system SHALL allow every disclosed skill tool when no sandbox permissions are configured, preserving the pre-existing behavior.

#### Scenario: No permissions configured

- **GIVEN** the enabled permission list is empty or omitted
- **WHEN** a disclosed skill tool is invoked
- **THEN** the tool SHALL run without a permission check

### Requirement: Permission requirements are resolved conservatively

The system SHALL resolve a disclosed skill tool's required permissions from the disclosing skill's declared permissions first, then from the built-in tool permission map for known tools, and SHALL fail closed when no requirement can be resolved and the enabled permission list is non-empty.

#### Scenario: Skill-declared permission is used

- **GIVEN** the disclosing skill declares a permission for the tool it includes
- **WHEN** the tool's requirement is resolved
- **THEN** the declared permission SHALL be the requirement checked

#### Scenario: Known built-in tool inherits its permission map entry

- **GIVEN** a disclosed tool is a known built-in tool and the skill declares no permission for it
- **WHEN** the tool's requirement is resolved
- **THEN** the built-in tool's registered permission requirements SHALL be used

#### Scenario: Unresolvable requirement fails closed

- **GIVEN** the enabled permission list is non-empty and no requirement can be resolved for a disclosed tool
- **WHEN** the tool is invoked
- **THEN** the invocation SHALL be refused and the unresolvable requirement SHALL be logged

#### Scenario: Unknown permission name fails closed

- **GIVEN** a disclosed skill tool's requirement includes a permission name the system does not recognize
- **WHEN** the tool is invoked
- **THEN** the invocation SHALL be refused and the unknown permission SHALL be logged

### Requirement: Enforcement runs on every invocation

The system SHALL perform the permission check on every invocation of a disclosed skill tool, never once at disclosure time, so a permission revoked at runtime takes effect immediately.

#### Scenario: Revoked permission takes effect on the next call

- **GIVEN** a disclosed skill tool ran successfully under an enabled permission
- **WHEN** that permission is no longer enabled and the tool is invoked again
- **THEN** the invocation SHALL be refused

### Requirement: Refusals surface as tool errors without leaking permissions

The system SHALL surface a permission refusal to the agent as a tool error result rather than a crash, and the error SHALL NOT disclose permissions the caller does not hold.

#### Scenario: Refusal reaches the agent as a tool error

- **GIVEN** a disclosed skill tool requiring a denied permission is invoked
- **WHEN** the refusal is produced
- **THEN** the agent SHALL receive a tool error result naming the tool and the missing permission, and the run SHALL NOT crash

#### Scenario: Error does not disclose unheld permissions

- **GIVEN** a permission refusal error is produced
- **WHEN** the error message is rendered
- **THEN** it SHALL name only the tool and the missing permission(s), not the caller's full permission list
