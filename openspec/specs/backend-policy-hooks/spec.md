# backend-policy-hooks Specification

## Purpose

Programmatic allow/deny validation of filesystem backend operations, enabling
content-aware, stateful, and auditable access control beyond declarative
glob-pattern permissions.

## Requirements

### Requirement: Policy hook configuration

The system SHALL accept a `sandbox.policyHooks` configuration section containing
a list of hook definitions, each with a unique `name`, a `hook` registry name,
an optional `operations` restriction, and optional `options`. The default SHALL
be an empty list, leaving the feature disabled.

#### Scenario: Valid hook definitions load

- **WHEN** config contains `sandbox.policyHooks` with entries naming registered
  built-in hooks
- **THEN** config loading succeeds and the hooks are available for wiring

#### Scenario: Unknown hook name rejected

- **WHEN** config contains a hook definition whose `hook` name is not in the
  registry
- **THEN** config validation fails with an error identifying the unknown hook

#### Scenario: Feature off by default

- **WHEN** no `policyHooks` are configured
- **THEN** backend operations pass through unmodified with zero behavioral change

### Requirement: Hook contract

Each policy hook SHALL receive an object `{ operation, path, content?, agent? }`
and return `{ allowed: boolean, reason?: string }`, synchronously or as a
promise. `content` SHALL be present for write-class operations and absent for
read-class operations.

#### Scenario: Hook receives operation context

- **WHEN** a write operation is intercepted
- **THEN** the hook receives the operation name, the target path, and the
  content being written

#### Scenario: Hook allows an operation

- **WHEN** a hook returns `{ allowed: true }`
- **THEN** the operation proceeds to the backend

#### Scenario: Hook denies an operation

- **WHEN** a hook returns `{ allowed: false, reason: "..." }`
- **THEN** the operation is rejected with a structured error result containing
  the denial reason, and the backend is never invoked

### Requirement: Fail-closed hook evaluation

The hook chain SHALL be fail-closed: a hook that throws an error or returns a
malformed response (non-object, or `allowed` not a boolean) SHALL deny the
operation, and the error condition SHALL be surfaced in the denial reason or
logs. Hooks SHALL execute in registration order, and the first denial SHALL
short-circuit the remaining hooks.

#### Scenario: Hook throws

- **WHEN** an intercepted hook throws an error
- **THEN** the operation is denied, the error is logged, and the denial reason
  indicates the hook failure

#### Scenario: Hook returns invalid shape

- **WHEN** a hook returns a non-object or an object whose `allowed` field is
  not a boolean
- **THEN** the operation is denied with a reason indicating the malformed
  response

#### Scenario: Multiple hooks, first denial wins

- **WHEN** several hooks apply to one operation and the first returns
  `allowed: false`
- **THEN** the operation is denied by that hook and subsequent hooks are not
  invoked

### Requirement: Backend operation interception

The system SHALL intercept `read`, `readRaw`, `write`, `edit`, and `delete`
operations on the composite filesystem backend before they are routed to
sub-backends, applying the configured hook chain to each.

#### Scenario: Write intercepted at routing layer

- **WHEN** a write reaches the composite backend with hooks configured
- **THEN** the hook chain evaluates before the operation is delegated to any
  sub-backend

#### Scenario: Denied write never reaches storage

- **WHEN** the hook chain denies a write
- **THEN** no sub-backend receives the write and the caller receives a
  structured denial error

### Requirement: Built-in quota hook

The system SHALL provide a `quota` built-in hook accepting a `maxBytes` option
that tracks cumulative allowed write bytes and denies any write whose content
would exceed the budget.

#### Scenario: Write within quota allowed

- **WHEN** a write's content size keeps cumulative written bytes at or below
  `maxBytes`
- **THEN** the hook allows the write

#### Scenario: Write exceeding quota denied

- **WHEN** a write's content size would push cumulative written bytes above
  `maxBytes`
- **THEN** the hook denies the write with a reason stating the quota was
  exceeded

### Requirement: Built-in content filter hook

The system SHALL provide a `contentFilter` built-in hook accepting a
`denyPatterns` option that denies writes whose content contains any of the
listed literal patterns.

#### Scenario: Matching content denied

- **WHEN** a write's content contains a deny pattern
- **THEN** the hook denies the write with a reason identifying the pattern

#### Scenario: Non-matching content allowed

- **WHEN** a write's content contains no deny pattern
- **THEN** the hook allows the write

### Requirement: Built-in audit hook

The system SHALL provide an `auditLog` built-in hook that logs every
intercepted operation's metadata (operation, path, allowed, reason) and SHALL
never log file content. The hook SHALL always allow the operation.

#### Scenario: Operation audited

- **WHEN** any intercepted operation is evaluated
- **THEN** an audit log entry records the operation, path, and decision without
  the file content

#### Scenario: Audit hook never denies

- **WHEN** the audit hook evaluates an operation
- **THEN** it returns `allowed: true` regardless of the operation

### Requirement: Hook registry prevents config injection

Hook definitions in configuration SHALL reference hooks by registry name only;
the system SHALL NOT accept executable hook code from configuration, and hook
names SHALL be validated against the registry at config load time.

#### Scenario: Registry-validated names

- **WHEN** config references a hook name that was never registered
- **THEN** config validation fails and no hook is wired

#### Scenario: Registered built-ins resolvable

- **WHEN** config references `quota`, `contentFilter`, or `auditLog`
- **THEN** the corresponding registered hook is resolved and wired
