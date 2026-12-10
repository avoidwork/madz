# api-tool Spec Delta

## REMOVED Requirements

### Requirement: api tool bypasses credential resolution under late injection
**Reason:** The RTE late-injection feature is removed entirely (issue #2338). The api tool bypass existed only to serve RTE mode; with the feature gone, credential resolution and host-permission checks are unconditional.
**Migration:** Provide credentials directly via environment variables or config. The api tool always resolves credentials and checks host permissions after removal.