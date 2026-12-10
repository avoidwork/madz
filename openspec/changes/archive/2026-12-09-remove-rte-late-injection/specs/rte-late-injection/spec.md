# rte-late-injection Spec Delta

## REMOVED Requirements

### Requirement: RTE late injection flag is configurable
**Reason:** The RTE late-injection feature is removed entirely; when madz runs inside a properly configured Docker container, the runtime environment is already correct and injecting RTE values at startup is redundant machinery (issue #2338).
**Migration:** Configure credentials directly via Docker compose `environment`/`env_file`, `--env-file`, or the runtime. No replacement injection mechanism is added.

### Requirement: Provider credential requirement is relaxed under late injection
**Reason:** The RTE late-injection feature is removed; the credential-relaxation behavior existed only to serve RTE mode.
**Migration:** Provide credentials directly. The local-host "not-needed" path in the OpenAI provider is unchanged.

### Requirement: api tool bypasses credential resolution under late injection
**Reason:** The RTE late-injection feature is removed; the api tool bypass existed only to serve RTE mode.
**Migration:** Provide credentials directly via environment variables or config.

### Requirement: Schema-level credential enforcement is gated under late injection
**Reason:** The RTE late-injection feature is removed; the schema-level enforcement gate existed only to serve RTE mode.
**Migration:** Provide required credentials in config or environment. Validation is unconditional after removal.