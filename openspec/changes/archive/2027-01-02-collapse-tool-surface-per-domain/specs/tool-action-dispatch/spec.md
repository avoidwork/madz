# tool-action-dispatch

## ADDED Requirements

### Requirement: Domain tools dispatch on an action enum

Each product-domain tool SHALL expose its capabilities through a single `action` enum rather than through multiple registered tool names. The tool name SHALL be the product domain, and every capability of that domain SHALL be reachable as one value of the `action` enum.

#### Scenario: Merged tool exposes all its capabilities
- **WHEN** a caller invokes a merged domain tool with a valid `action` value
- **THEN** the system dispatches to that capability and returns its structured result

#### Scenario: Domain has exactly one registered tool
- **WHEN** the tool registry is built
- **THEN** each product domain appears exactly once, and no retired tool name is registered

### Requirement: Unknown actions are rejected with a structured error

A domain tool SHALL reject an `action` value outside its enum with a structured error object rather than throwing or executing a default capability.

#### Scenario: Caller supplies an unrecognized action
- **WHEN** a caller invokes a domain tool with an `action` value not in its enum
- **THEN** the system returns a structured error identifying the invalid action

#### Scenario: Caller omits the action
- **WHEN** a caller invokes a domain tool without an `action` value
- **THEN** the system returns a structured error rather than selecting a default capability

### Requirement: Privileged actions are gated at runtime by permission

A domain tool SHALL register on its lowest permission requirement and SHALL reject a privileged action at runtime when that action's permission is absent from the enabled set. Merging tools SHALL NOT weaken an existing permission gate.

#### Scenario: Privileged action without its permission
- **WHEN** a caller invokes a privileged action on a domain tool in a session where that action's permission is not enabled
- **THEN** the system returns a structured error naming the required permission and performs no side effect

#### Scenario: Non-privileged action with its permission
- **WHEN** a caller invokes a non-privileged action on a domain tool in a session where only the tool's lowest permission is enabled
- **THEN** the system executes the action normally

#### Scenario: Tool registration is not widened by a merge
- **WHEN** two tools with different permission requirements are merged into one domain tool
- **THEN** the merged tool registers on the lower permission and the privileged action remains unreachable without its own permission

### Requirement: Action-specific fields are rejected for the wrong action

A domain tool SHALL reject fields that apply only to a different action, so the schema makes explicit which parameters belong to which action.

#### Scenario: Caller supplies a field belonging to another action
- **WHEN** a caller invokes a domain tool with a field that is valid only for a different action
- **THEN** the system returns a structured error identifying the field and the action it belongs to

### Requirement: Subagent tool lists reflect the merged surface

The tool list rendered into each subagent's description SHALL be derived from the merged tool classifications and SHALL name only tools that are actually registered.

#### Scenario: Subagent description is built after a merge
- **WHEN** subagent definitions are created
- **THEN** each subagent's description lists its tools by their current registered names, with no retired name present

#### Scenario: Merged tool reaches the same subagents as its predecessors
- **WHEN** a subagent type was classified for either of two tools that were merged
- **THEN** that subagent type receives the merged tool