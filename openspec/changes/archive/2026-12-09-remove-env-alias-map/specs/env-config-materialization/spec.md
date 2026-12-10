# env-config-materialization Spec Delta

## REMOVED Requirements

### Requirement: Alias map overrides destination
**Reason:** The alias-map remapping layer is removed entirely (issue #2337). The "Alias map overrides destination" requirement described behavior that existed only to serve the `MADZ_ENV_ALIAS_MAP` feature; with the feature gone, the requirement no longer applies. Direct env-var override requirements in this capability are unchanged.
**Migration:** Pass environment variables through directly via Docker compose `environment`/`env_file`, `--env-file`, or the runtime. The direct env→config resolution path (`syncEnv` / `_resolveEnvRecursively`) is unchanged.