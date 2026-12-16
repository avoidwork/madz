# code-interpreter Specification

## Purpose

Provides a sandboxed, in-process JavaScript interpreter tool that lets an agent write and execute code in isolation, with a per-call execution timeout and a bounded output/context cap.

## Requirements

### Requirement: Execute agent code in a sandboxed runtime
The system SHALL provide a `codeInterpreter` tool that executes agent-supplied JavaScript in a sandboxed, in-process runtime, returning the result to the model.

#### Scenario: Successful execution
- **WHEN** the agent invokes the `codeInterpreter` tool with valid JavaScript code
- **THEN** the system executes the code in the sandboxed runtime and returns the computed result

#### Scenario: Execution error
- **WHEN** the agent-supplied code throws an error
- **THEN** the system returns a structured error result describing the failure

### Requirement: Enforce a per-call execution timeout
The system SHALL enforce a per-call execution timeout so that long-running or infinite code does not hang the agent.

#### Scenario: Timeout on long-running code
- **WHEN** the agent-supplied code runs longer than the configured execution timeout
- **THEN** the system aborts the execution and returns a timeout result

### Requirement: Cap the output and context returned to the model
The system SHALL cap the output and context returned to the model so that oversized results do not blow up the model context.

#### Scenario: Output cap enforced
- **WHEN** the agent-supplied code produces output exceeding the configured cap
- **THEN** the system truncates the output and returns a bounded result

### Requirement: Validate all tool input
The system SHALL validate all `codeInterpreter` tool input through a Zod schema, rejecting invalid input.

#### Scenario: Invalid input rejected
- **WHEN** the agent invokes the `codeInterpreter` tool with invalid input
- **THEN** the system rejects the invocation with a validation error

### Requirement: Register the tool with permissions and classifications
The system SHALL register the `codeInterpreter` tool in the tool registry with appropriate permissions and agent-type classifications, so it is available only when the required permissions are enabled.

#### Scenario: Tool registered when permissions enabled
- **WHEN** the required permissions are enabled in the sandbox configuration
- **THEN** the `codeInterpreter` tool is included in the built tool set

#### Scenario: Tool omitted when permissions disabled
- **WHEN** the required permissions are not enabled in the sandbox configuration
- **THEN** the `codeInterpreter` tool is omitted from the built tool set
