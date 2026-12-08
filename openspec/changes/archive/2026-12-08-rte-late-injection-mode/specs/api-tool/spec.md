# Spec Delta

## ADDED Requirements

### Requirement: api tool bypasses credential resolution under late injection
When the `rteLateInjection` flag is set, the `api` tool SHALL skip credential resolution and SHALL NOT attach an auth header, sending the request bare for the runtime environment to decorate.

#### Scenario: resolveCredential does not fail on unset env vars
- **WHEN** the flag is set and a referenced credential env var is unset
- **THEN** credential resolution does not fail

#### Scenario: No auth header attached
- **WHEN** the flag is set and a request is sent
- **THEN** the request is sent without an `Authorization` header
