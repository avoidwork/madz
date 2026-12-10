# Spec Delta

## REMOVED Requirements

### Requirement: Config schema declares the rteLateInjection flag
**Reason:** The RTE late-injection feature is removed (issue #2338); the `rteLateInjection` schema field and its `RTE_LATE_INJECTION` env-var resolution no longer exist.
**Migration:** Remove the `rteLateInjection` key from `config.yaml` and unset `RTE_LATE_INJECTION`; the key is no longer part of `ConfigSchema` or `KNOWN_SECTIONS`.