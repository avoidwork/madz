# Spec Delta

## REMOVED Requirements

### Requirement: RTE late injection flag is configurable
**Reason:** The RTE late-injection feature is removed; a properly configured Docker container already provides the correct runtime environment, so the flag and its startup-time mutation path are redundant machinery.
**Migration:** Remove `rteLateInjection` from `config.yaml` and unset `RTE_LATE_INJECTION`. The env var is no longer recognized and is filtered out by `syncEnv`.

### Requirement: Provider credential requirement is relaxed under late injection
**Reason:** Credential enforcement is unconditional now; the RTE no longer decorates auth on the wire.
**Migration:** Provide real provider credentials (or use a local OpenAI-compatible host, which keeps the `"not-needed"` placeholder path).

### Requirement: api tool bypasses credential resolution under late injection
**Reason:** The `api` tool always resolves credentials and enforces host-permission checks; there is no bare-request mode.
**Migration:** Configure credential profiles with the environment variables that hold the secrets, as before the feature existed.

### Requirement: Schema-level credential enforcement is gated under late injection
**Reason:** `ApiCredentialSchema` always enforces credential-presence requirements; there is no gating flag.
**Migration:** Configs that omit required credential fields now fail validation, as they did before the feature existed.