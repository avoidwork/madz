# custom-backend-registry Specification

## Purpose

Defines how operators plug custom storage backends implementing the public `BackendProtocolV2` interface into madz via configuration: path allowlisting, protocol validation at startup, CompositeBackend routing, public documentation, and an implementation template.

## Requirements

### Requirement: Public BackendProtocolV2 Reference Documentation

The system SHALL publish a reference document (`docs/BACKENDS.md`) describing the `BackendProtocolV2` interface: every required method with its signature and structured return type, the optional `delete` method, the backend lifecycle (config declaration → path validation → module import → protocol validation → registration → routing), and the security model for custom backends. The document SHALL be linked from the documentation index.

#### Scenario: Developer reads the protocol reference

- **WHEN** a developer opens `docs/BACKENDS.md`
- **THEN** they find every required method (ls, read, readRaw, write, edit, grep, glob) with its signature, return type, and the documented lifecycle and security expectations

#### Scenario: Protocol reference is discoverable

- **WHEN** a developer browses the documentation index (`docs/README.md`)
- **THEN** the backend protocol reference is linked

### Requirement: Backends Configuration Section

The system SHALL accept a top-level `backends` config section: a record keyed by backend name, where each entry declares a `module` path (string, required), a `route` prefix (string, required, MUST start with `/` and MUST NOT be `/`), and an `enabled` flag (boolean, default `true`). The section SHALL default to an empty record so zero-config behavior is unchanged.

#### Scenario: Default config has no custom backends

- **WHEN** `config.yaml` contains no `backends` section
- **THEN** the resolved config contains `backends: {}` and startup behavior is identical to before this feature

#### Scenario: Valid backend entry parses

- **WHEN** a `backends` entry declares `module: ./backends/mine.js` and `route: /mine/`
- **THEN** the config validates and the entry is available to the registry

#### Scenario: Invalid route is rejected

- **WHEN** a `backends` entry declares a route that does not start with `/` or is exactly `/`
- **THEN** config validation rejects the entry with a structured error

### Requirement: Backend Module Path Allowlisting

The system SHALL validate every configured backend module path against an allowlist of directories (the project root by default) before importing it. Paths that escape the allowlist (directory traversal, absolute paths outside an allowed directory) or are not existing files SHALL be rejected. The system SHALL NOT use `eval` or `new Function`; backend modules SHALL be loaded via dynamic `import()` of the resolved, allowlisted file path only.

#### Scenario: Path inside the allowlist is accepted

- **WHEN** a backend module path resolves to an existing file inside the project root
- **THEN** path validation succeeds and returns the resolved absolute path

#### Scenario: Traversal path is rejected

- **WHEN** a backend module path contains `..` segments that resolve outside the allowlisted directories
- **THEN** the path is rejected and the backend is not imported

#### Scenario: Non-existent module is rejected

- **WHEN** a backend module path resolves to a file that does not exist
- **THEN** the path is rejected with a structured error

### Requirement: BackendProtocolV2 Conformance Validation

The system SHALL validate that each loaded custom backend conforms to `BackendProtocolV2`: the required methods (ls, read, readRaw, write, edit, grep, glob) MUST exist and be functions, the optional `delete` method MAY be absent, and a write/read smoke round trip SHALL confirm operations return structured result objects. Validation SHALL report all violations for a backend as a structured list.

#### Scenario: Conforming backend passes validation

- **WHEN** a loaded backend implements all required methods as functions and its write/read round trip returns structured results
- **THEN** validation passes and the backend is registered

#### Scenario: Backend missing a method fails validation

- **WHEN** a loaded backend lacks one or more required methods
- **THEN** validation fails with a structured violation naming the backend and the missing method(s)

#### Scenario: Backend that throws fails the smoke check

- **WHEN** a loaded backend's write or read operation throws
- **THEN** validation fails with a structured violation and the exception does not propagate unhandled

### Requirement: Startup Registry Loads and Skips Invalid Backends

The system SHALL load all enabled custom backends at startup and return a routing map from normalized route prefixes to backend instances. A backend that fails path validation, import, or protocol validation SHALL be logged through the structured logger and skipped; startup SHALL NOT crash because of an invalid backend. Concurrent registry loads SHALL be serialized so each backend is loaded at most once.

#### Scenario: Valid backends produce a routing map

- **WHEN** startup runs with two valid custom backends configured
- **THEN** the registry returns a map keyed by both normalized routes with the corresponding backend instances

#### Scenario: One invalid backend does not block the others

- **WHEN** startup runs with one valid and one invalid custom backend
- **THEN** the valid backend is registered, the invalid one is logged and skipped, and startup completes

#### Scenario: Disabled backends are not loaded

- **WHEN** a `backends` entry sets `enabled: false`
- **THEN** the registry does not import or validate that module

### Requirement: Custom Backends Route Through CompositeBackend

The system SHALL register validated custom backends in the agent's `CompositeBackend` routing table alongside the built-in routes. Custom routes SHALL NOT shadow built-in routes; a collision SHALL be logged and the colliding registration skipped. Custom backend operations SHALL flow through the same policy-hook wrapping as all other routes.

#### Scenario: Custom route serves file operations

- **WHEN** a file operation targets a path under a registered custom route
- **THEN** the operation is routed to the custom backend and returns its structured result

#### Scenario: Collision with a built-in route is skipped

- **WHEN** a custom backend declares a route that collides with a built-in route (e.g. `/memories/`)
- **THEN** the collision is logged and the custom backend is not registered for that route

### Requirement: Custom Backend Implementation Template

The system SHALL ship a template (`templates/backend/`) containing a fully commented in-memory `BackendProtocolV2` implementation and a README explaining registration via the `backends` config section and the security expectations (backends manage their own credentials; module paths must live in allowed directories). The template SHALL pass the system's protocol validation.

#### Scenario: Template passes validation

- **WHEN** the template backend module is loaded and validated by the registry
- **THEN** protocol validation passes

#### Scenario: Template README documents registration

- **WHEN** a developer reads `templates/backend/README.md`
- **THEN** they find the `config.yaml` snippet needed to register the template backend and the security expectations

### Requirement: Custom Backends Manage Their Own Credentials

The system SHALL NOT handle, store, log, or inject credentials for custom backends. Credential management is the custom backend's responsibility, and the documentation SHALL state this explicitly.

#### Scenario: No credential handling by madz

- **WHEN** a custom backend requires credentials for its storage system
- **THEN** the backend obtains them itself (e.g. from its own environment variables) and madz neither reads nor logs them
