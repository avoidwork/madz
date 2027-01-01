# Spec: interpreter-task-dispatch

## Purpose

Defines interpreter-dispatched subagent delegation: the `task()` global, depth bounding, privilege checking, and error semantics.

## ADDED Requirements

### Requirement: task() Global Availability
The system SHALL expose a `task(name, instruction)` async function as a global within a subagent's interpreter context. It SHALL NOT be available outside a subagent context.

#### Scenario: task() available in subagent context
- **WHEN** a subagent's interpreter script calls `task("code-review", "review the diff")`
- **THEN** the named subagent is dispatched and the result resolves

#### Scenario: task() unavailable outside subagent
- **WHEN** code runs outside a subagent's interpreter context
- **THEN** `task` is not defined (ReferenceError or undefined)

### Requirement: Unknown Subagent Rejection
Dispatching to a subagent name not in the registry SHALL reject with a clear error naming the target.

#### Scenario: Unknown name rejects
- **WHEN** `task("nonexistent", "...")` is called
- **THEN** the promise rejects with an error naming "nonexistent"

### Requirement: Depth Bounding
The system SHALL enforce a maximum delegation depth (configurable via `agent.maxDelegationDepth`, default 3). Exceeding the depth SHALL reject with a clear error.

#### Scenario: Depth exceeded
- **WHEN** a delegation chain reaches the maximum depth
- **THEN** the next `task()` call rejects with a depth-exceeded error

### Requirement: Self-Delegation Rejection
A subagent SHALL NOT delegate to itself.

#### Scenario: Self-delegation caught
- **WHEN** a subagent calls `task(ownName, "...")`
- **THEN** the promise rejects with a self-delegation error

### Requirement: Privilege Check
The target subagent's permissions SHALL be checked against the caller's. Delegation may not exceed what the caller may do.

#### Scenario: Privilege escalation blocked
- **WHEN** a low-privilege subagent delegates to a high-privilege sibling
- **THEN** the dispatch is rejected with a permission error

### Requirement: Registry Not Exposed
The `task()` global SHALL NOT expose the subagent registry or any object that could be used to reach a subagent outside the allowed set.

#### Scenario: Registry inaccessible
- **WHEN** interpreter code inspects the globals
- **THEN** no registry object or subagent list is accessible