# namecom-api

## MODIFIED Requirements

### Requirement: Tool registration

The system MUST register the `dns` domain tool in `src/tools/index.js` with `network:outbound` permission and appropriate agent classifications. The tool SHALL be named `dns`, reflecting its product domain rather than its vendor. The former `namecom` tool name SHALL NOT be registered.

#### Scenario: Tool is registered
- **WHEN** the system starts
- **THEN** the `dns` tool is available to agents with `network:outbound` permission

#### Scenario: Vendor-named tool is not registered
- **WHEN** the tool registry is built
- **THEN** no tool is registered under the `namecom` name

## ADDED Requirements

### Requirement: DNS tool dispatches on an action enum

The `dns` domain tool SHALL expose its capabilities through an `action` enum, dispatching to the named operation. The tool SHALL be named after its product domain rather than its vendor.

#### Scenario: Lookup action performs a DNS operation
- **WHEN** the `dns` tool is invoked with a valid `action` value
- **THEN** the system dispatches to that operation and returns the structured result

#### Scenario: Unknown action is rejected
- **WHEN** the `dns` tool is invoked with an `action` value outside its enum
- **THEN** the system returns a structured error identifying the invalid action