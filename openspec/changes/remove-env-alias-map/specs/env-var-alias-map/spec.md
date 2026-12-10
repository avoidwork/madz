# env-var-alias-map Spec Delta

## REMOVED Requirements

### Requirement: Environment-only alias map
**Reason:** The alias-map remapping layer is removed entirely; when madz runs inside a properly configured Docker container, environment variables are already available to the process and the mapping layer is redundant (issue #2337).
**Migration:** Pass environment variables through directly via Docker compose `environment`/`env_file`, `--env-file`, or the runtime. The direct env→config resolution path (`syncEnv`) is unchanged and covers the supported configuration path.

### Requirement: Destination resolves the config path
**Reason:** The alias-map feature is removed; destination resolution existed only to serve the alias map.
**Migration:** None — no replacement mechanism; direct env passthrough is the single supported path.

### Requirement: Source supplies the value
**Reason:** The alias-map feature is removed; source-value writing existed only to serve the alias map.
**Migration:** None — set the destination environment variable directly.

### Requirement: Map is applied last
**Reason:** The alias-map feature is removed; the applied-last ordering existed only to serve the alias map.
**Migration:** None.

### Requirement: Strict validation of the map
**Reason:** The alias-map feature is removed; map validation existed only to serve the alias map.
**Migration:** None.

### Requirement: Map carries names only
**Reason:** The alias-map feature is removed; the names-only constraint existed only to serve the alias map.
**Migration:** None.