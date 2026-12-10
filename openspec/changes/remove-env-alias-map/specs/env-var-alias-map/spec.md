# env-var-alias-map — Delta

## REMOVED Requirements

### Requirement: Environment-only alias map
**Reason:** The env variable mapping feature is removed entirely; when Docker is configured properly, environment variables are already available to the process and the remapping layer is redundant.
**Migration:** Pass environment variables directly to the container (compose `environment`/`env_file`, `docker run --env`/`--env-file`). `MADZ_ENV_ALIAS_MAP` is ignored after removal.

### Requirement: Destination resolves the config path
**Reason:** Removed together with the alias-map feature — no destination resolution remains because no remapping occurs.
**Migration:** Use the env var name madz derives for the target config path directly.

### Requirement: Source supplies the value
**Reason:** Removed together with the alias-map feature — there is no source/destination value transfer anymore.
**Migration:** Set the destination env var directly with the desired value.

### Requirement: Map is applied last
**Reason:** Removed together with the alias-map feature — the final remapping pass no longer exists; direct env resolution ordering is unchanged.
**Migration:** None required; direct env→config resolution behavior is unchanged.

### Requirement: Strict validation of the map
**Reason:** Removed together with the alias-map feature — there is no map to validate.
**Migration:** None required.

### Requirement: Map carries names only
**Reason:** Removed together with the alias-map feature — the map no longer exists.
**Migration:** None required.