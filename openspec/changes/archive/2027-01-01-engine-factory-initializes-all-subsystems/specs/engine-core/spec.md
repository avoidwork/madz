# Spec Delta

## MODIFIED Requirements

### Requirement: Engine factory

The system SHALL provide an engine factory that initializes all subsystems (config, telemetry, scheduler, skills, memory, session state, checkpointer, orchestrator, GC, cron, Slack, onboarding) and returns a capability object. The factory SHALL be idempotent: repeated initialization requests share one run.

#### Scenario: Engine boots headless

- **WHEN** the engine factory is invoked without any frontend attached
- **THEN** all subsystems initialize and the capability object is returned without error

#### Scenario: Repeated initialization

- **WHEN** the engine factory is invoked a second time while the first run is in progress or complete
- **THEN** the same capability object is returned and subsystems are not re-initialized

### Requirement: Shutdown

The engine SHALL shut down all subsystems (GC manager, loop detector pool, listeners, MCP adapters, telemetry, scheduler) idempotently.

#### Scenario: Shutdown after use

- **WHEN** a frontend triggers shutdown
- **THEN** all subsystems release their resources and repeated shutdown requests are no-ops
