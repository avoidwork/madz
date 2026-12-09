# rte-late-injection Specification

## Purpose

Defines the `RTE_LATE_INJECTION` mode that lets the harness run with bare requests and no credential requirements, deferring all auth decoration to the runtime environment (RTE) at the transport layer.

## Requirements

### Requirement: RTE late injection flag is configurable
The system SHALL support an opt-in boolean flag, `RTE_LATE_INJECTION`, surfaced as both an environment variable and a top-level `rteLateInjection` key in `config.yaml`, defaulting to `false`.

#### Scenario: Flag enabled via environment variable
- **WHEN** the `RTE_LATE_INJECTION` environment variable is set to `true`
- **THEN** the resolved config has `rteLateInjection` set to `true`

#### Scenario: Flag enabled via config.yaml
- **WHEN** the `rteLateInjection` key is set to `true` in `config.yaml`
- **THEN** the resolved config has `rteLateInjection` set to `true`

#### Scenario: Flag defaults to false
- **WHEN** neither the environment variable nor the config key is set
- **THEN** the resolved config has `rteLateInjection` set to `false`

### Requirement: Provider credential requirement is relaxed under late injection
When the flag is set, the system SHALL NOT require a provider credential for authorization; a request is sent bare for the RTE to decorate.

#### Scenario: OpenAI provider does not throw without apiKey
- **WHEN** the flag is set and the OpenAI provider has no `credentials.apiKey`
- **THEN** the provider is configured with a placeholder and the request is sent without throwing

#### Scenario: Default behavior unchanged when flag unset
- **WHEN** the flag is unset and the OpenAI provider has no `credentials.apiKey`
- **THEN** the provider throws as before

#### Scenario: Credentials still honored when present
- **WHEN** the flag is set and a provider credential is present
- **THEN** the credential is still used for the request

### Requirement: api tool bypasses credential resolution under late injection
When the flag is set, the `api` tool SHALL skip credential resolution and SHALL NOT attach an auth header, sending the request bare for the RTE to decorate.

#### Scenario: resolveCredential does not fail on unset env vars
- **WHEN** the flag is set and a referenced credential env var is unset
- **THEN** credential resolution does not fail

#### Scenario: No auth header attached
- **WHEN** the flag is set and a request is sent
- **THEN** the request is sent without an `Authorization` header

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
