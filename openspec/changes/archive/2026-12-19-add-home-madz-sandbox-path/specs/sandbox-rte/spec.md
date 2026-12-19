# Spec Delta

## MODIFIED Requirements

### Requirement: Filesystem Access Control
The sandbox SHALL restrict file access to explicitly permitted paths. Skill scripts SHALL NOT be able to read or write outside the sandbox path and the mapped memory directory. The default `sandbox.paths` allowlist in `config.yaml` SHALL include `/home/madz` as a permitted path in addition to `/tmp`.

#### Scenario: Skill reads a permitted file
- **WHEN** a skill performs a filesystem read via `fs.readFile`
- **THEN** the system resolves the path and succeeds only if the resolved path falls within the allowed scope

#### Scenario: Skill attempts to access an unauthorized path
- **WHEN** a skill attempts to read a file outside its sandbox
- **THEN** the system intercepts the call and throws an `AccessDeniedError`

#### Scenario: /home/madz is a permitted sandbox path
- **WHEN** `config.yaml` is parsed
- **THEN** `sandbox.paths` contains `/home/madz` as the last entry, in addition to `/tmp`
