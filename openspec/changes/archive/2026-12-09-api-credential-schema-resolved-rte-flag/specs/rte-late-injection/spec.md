# Spec Delta

## MODIFIED Requirements

### Requirement: Schema-level credential enforcement is gated under late injection
When the flag is set, the system SHALL accept a config that omits a credential that would otherwise be required for authorization. The gate SHALL read the resolved config value — not the raw `RTE_LATE_INJECTION` environment variable — so the flag is honored regardless of whether it was supplied via the environment variable, `config.yaml`, or `MADZ_ENV_ALIAS_MAP`.

#### Scenario: Config with omitted credential validates
- **WHEN** the flag is set and a config omits a required credential
- **THEN** the config passes validation

#### Scenario: Default validation unchanged when flag unset
- **WHEN** the flag is unset and a config omits a required credential
- **THEN** the config fails validation as before

#### Scenario: Flag enabled via config.yaml opens the gate
- **WHEN** `rteLateInjection` is set to `true` in `config.yaml` with no `RTE_LATE_INJECTION` environment variable, and a credential profile omits a required credential
- **THEN** the config passes validation

#### Scenario: Flag enabled via the alias map opens the gate
- **WHEN** the flag is supplied only via `MADZ_ENV_ALIAS_MAP` (a mapped source variable resolving onto `RTE_LATE_INJECTION`), and a credential profile omits a required credential
- **THEN** the config passes validation

#### Scenario: Gate and runtime agree on the flag
- **WHEN** the flag is resolved to `true` from any source
- **THEN** the schema gate and the runtime `isRteLateInjection()` both observe `true` — there is a single source of truth