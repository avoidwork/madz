# Spec Delta: api-tool

## MODIFIED Requirements

### Requirement: api tool bypasses credential resolution under late injection
When the `rteLateInjection` flag is set, the `api` tool SHALL skip credential resolution and SHALL NOT attach an auth header, sending the request bare for the runtime environment to decorate. Credential host pinning and unknown-credential rejection are policy controls and SHALL be enforced in both modes.

#### Scenario: resolveCredential does not fail on unset env vars
- **WHEN** the flag is set and a referenced credential env var is unset
- **THEN** credential resolution does not fail

#### Scenario: No auth header attached
- **WHEN** the flag is set and a request is sent to a host permitted by the credential's `hosts` list
- **THEN** the request is sent without an `Authorization` header

#### Scenario: Host pinning enforced under late injection
- **WHEN** the flag is set and the request URL host does not match the credential's non-empty `hosts` list
- **THEN** the request is rejected with a "not permitted for host" error and no request is sent

#### Scenario: Unknown credential rejected under late injection
- **WHEN** the flag is set and the `credential` name is not in the configured credential profiles
- **THEN** the request is rejected with an "Unknown credential" error