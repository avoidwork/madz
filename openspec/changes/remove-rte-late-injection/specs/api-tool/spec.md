# Spec Delta

## REMOVED Requirements

### Requirement: api tool bypasses credential resolution under late injection
**Reason:** The RTE late-injection feature is removed (issue #2338); the `api` tool always resolves credentials and enforces host-permission checks.
**Migration:** Configure credential profiles with the environment variables that hold the secrets; requests with a `credential` always carry the resolved auth header.