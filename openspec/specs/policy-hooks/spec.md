# policy-hooks Specification

## Purpose

Programmatic allow/deny validators that run on backend operations before they execute, providing fine-grained access control beyond static permission scopes.

## Requirements

### Requirement: Policy Hook Registration

The system SHALL provide a registry where named policy hook functions can be registered programmatically. Each hook receives an operation descriptor and returns a promise resolving to `{ allowed: boolean, reason?: string }`.

#### Scenario: Register a hook
- **WHEN** `registerPolicyHook("quota", fn)` is called with a valid name and async function
- **THEN** the hook is stored in the registry and retrievable via `getPolicyHook("quota")`

#### Scenario: Duplicate registration
- **WHEN** `registerPolicyHook("quota", fn2)` is called after `registerPolicyHook("quota", fn1)`
- **THEN** the second registration overwrites the first (last-wins)

#### Scenario: List registered hooks
- **WHEN** `listPolicyHooks()` is called
- **THEN** it returns an array of all registered hook names

### Requirement: Policy Enforcement

The system SHALL enforce registered policy hooks on backend operations before they execute. Hooks are bound to operations via `sandbox.policyHooks` config.

#### Scenario: No hooks configured
- **WHEN** `sandbox.policyHooks` is empty or absent
- **THEN** `enforcePolicy(operation)` returns `{ allowed: true }` with zero overhead

#### Scenario: Single hook allows
- **WHEN** a matching hook returns `{ allowed: true }`
- **THEN** `enforcePolicy(operation)` returns `{ allowed: true }`

#### Scenario: Single hook denies
- **WHEN** a matching hook returns `{ allowed: false, reason: "quota exceeded" }`
- **THEN** `enforcePolicy(operation)` returns `{ allowed: false, reason: "quota exceeded" }`

#### Scenario: Multiple hooks — all must allow
- **WHEN** two hooks match an operation and one returns `{ allowed: false }`
- **THEN** `enforcePolicy(operation)` returns `{ allowed: false }` with the denying hook's reason

#### Scenario: Hook throws — fail closed
- **WHEN** a matching hook throws an error
- **THEN** `enforcePolicy(operation)` returns `{ allowed: false, reason: "hook error" }` and the error is logged

#### Scenario: Hook times out — fail closed
- **WHEN** a matching hook does not resolve within the timeout (default 5000ms)
- **THEN** `enforcePolicy(operation)` returns `{ allowed: false, reason: "hook timeout" }`

### Requirement: Config Schema

The system SHALL accept a `sandbox.policyHooks` config array binding registered hooks to operations.

#### Scenario: Valid config
- **WHEN** `sandbox.policyHooks` contains `[{ name: "write-quota", hook: "quota", operations: ["write", "edit"], options: { maxBytes: 1048576 } }]`
- **THEN** the config validates successfully

#### Scenario: Empty operations rejected
- **WHEN** a binding has `operations: []`
- **THEN** the config schema rejects it

#### Scenario: Default is empty
- **WHEN** `sandbox.policyHooks` is not specified in config
- **THEN** it defaults to an empty array

### Requirement: Startup Validation

The system SHALL validate that all configured hook names exist in the registry at startup. An unknown hook name is a startup error.

#### Scenario: Unknown hook name
- **WHEN** `sandbox.policyHooks` references a hook name not in the registry
- **THEN** `validatePolicyHooks()` throws an Error naming the missing hook

#### Scenario: All hooks registered
- **WHEN** all configured hook names exist in the registry
- **THEN** `validatePolicyHooks()` completes without error

### Requirement: Operation Descriptor

The system SHALL pass an operation descriptor to each hook containing the action, optional path/URL, and optional payload metadata.

#### Scenario: Write operation descriptor
- **WHEN** a write operation is checked
- **THEN** the hook receives `{ action: "write", path: "/some/file", payload: { size: 2048 } }`

### Requirement: Security — Fail Closed

Policy hooks SHALL fail closed: a hook that throws or times out denies the operation. Hooks must not grant access that declarative permissions already refused.

#### Scenario: Permission check runs first
- **WHEN** the declarative permission check denies an operation
- **THEN** policy hooks are not invoked (the operation is already denied)

#### Scenario: Sensitive options not logged
- **WHEN** a hook's `options` contain sensitive values (paths, patterns)
- **THEN** those values are not logged in full
