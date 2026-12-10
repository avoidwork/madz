# env-config-materialization — Delta

## REMOVED Requirements

### Requirement: Alias map overrides destination
**Reason:** The env variable alias-map remapping layer is removed; direct env→config resolution (`syncEnv` / `_resolveEnvRecursively`) remains the only mechanism.
**Migration:** Pass environment variables directly to the container using the env var names madz derives for config paths; no alias map is needed.