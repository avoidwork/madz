# Proposal

## Why

In deployments where a runtime environment (RTE) manages secrets and injects auth values on the wire, the harness must not enforce credential presence itself. Today the OpenAI provider throws when `credentials.apiKey` is absent, the `api` tool's `resolveCredential` fails when referenced env vars are unset, and zod schemas reject configs that omit credentials — so a late-injection deployment fails startup or every request. This change adds an opt-in mode that lets the harness run with bare requests and no credential requirements, deferring all auth decoration to the RTE.

## What Changes

- Add a single boolean flag `RTE_LATE_INJECTION`, surfaced as both an env var and a `config.yaml` top-level key (`rteLateInjection`), defaulting to `false`.
- Relax the OpenAI provider credential throw: when the flag is set and `credentials.apiKey` is absent, configure a placeholder instead of throwing, so the request goes out for the RTE to decorate.
- Bypass credential resolution in the `api` tool: `resolveCredential` must not fail on unset env vars, and the request is sent bare without an `Authorization` header.
- Gate schema-level credential enforcement so an unset credential is accepted rather than rejected when the flag is set.
- No required headers or config values are enforced for provider authorization when the flag is set.

## Capabilities

### New Capabilities
- `rte-late-injection`: Owns the behavior of the `RTE_LATE_INJECTION` mode — the opt-in flag, the relaxation of provider credential requirements, the bypass of `api` tool credential resolution, and the gating of schema-level credential enforcement so the harness never requires a credential or config value for provider authorization.

### Modified Capabilities
- `config-system`: The `ConfigSchema` gains a new top-level `rteLateInjection` boolean (default `false`), resolvable from the `RTE_LATE_INJECTION` env var and recognized by `KNOWN_SECTIONS` for `syncEnv`.
- `api-tool`: The `api` tool's credential handling gains a late-injection path where `resolveCredential` is skipped and no auth header is attached when the flag is set.

## Impact

- **Code**: `src/config/config.js`, `src/config/loader.js`, `src/config/schemas/api.js`, `src/config/schemas/providers.js`, `src/provider/openai.js`, `src/tools/api/index.js`.
- **Config**: New top-level `rteLateInjection` key in `config.yaml` and `RTE_LATE_INJECTION` env var.
- **Dependencies**: None new — uses existing zod and config infrastructure.
- **Security**: Opt-in only; shifts auth responsibility to the RTE. The harness still enforces its URL allowlist and SSRF checks; only credential validation is relaxed. Enabling this mode means the harness no longer authenticates requests itself.

## Non-goals

- No new secret storage or credential handling; secrets remain in `process.env` only.
- No new provider type (e.g., `auth: none`); the flag is a validation/behavior gate, not a provider abstraction.
- No unconditional relaxation of credential requirements — the flag must be opt-in to preserve the default security posture.
- No change to the URL allowlist, SSRF checks, or other non-credential validation.
