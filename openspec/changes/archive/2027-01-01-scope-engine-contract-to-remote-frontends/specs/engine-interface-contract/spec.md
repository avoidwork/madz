# Spec Delta

## MODIFIED Requirements

### Requirement: Transport independence

The contract SHALL govern the remote transport boundary: Zod-validated commands and the canonical stream event schema are the interface remote frontends (web UI, desktop app, anything connecting over the network transport) consume, and the same schemas SHALL be usable over any network transport without modification. In-process frontends (the terminal UI, CLI modes) SHALL instead consume the engine capability object returned by the engine factory, which is the stable in-process API: its turn-lifecycle methods and introspection bindings are versioned and documented as such, and in-process frontends SHALL NOT be required to serialize their calls through the contract's command schemas.

#### Scenario: Same contract over two transports

- **WHEN** two remote frontends on different network transports send the same command
- **THEN** both receive validation and event semantics identical to each other

#### Scenario: In-process frontend consumes the capability object

- **WHEN** an in-process frontend drives a conversation turn
- **THEN** it calls the engine capability object's methods directly, without Zod command validation, and receives stream events through the registered callback

#### Scenario: Remote frontend is rejected on invalid command

- **WHEN** a remote frontend sends a command that fails schema validation
- **THEN** the command is rejected with a structured error and never reaches the engine