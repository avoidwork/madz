# config-system Spec Delta

## REMOVED Requirements

### Requirement: Config schema declares the rteLateInjection flag
**Reason:** The RTE late-injection feature is removed entirely (issue #2338). The `rteLateInjection` config key and its env-var resolution existed only to serve the RTE mode; with the feature gone, the requirement no longer applies.
**Migration:** None — the key is simply removed from the schema. Config validation is unaffected for all other keys.