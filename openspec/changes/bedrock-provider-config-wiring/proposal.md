# Proposal

## Why

The AWS Bedrock provider is fully implemented and tested, but unreachable at runtime. `config.yaml` has no `bedrock:` block, and `ProvidersSchema` (`src/config/schemas/providers.js:149`) is `z.object({}).passthrough()`, so `buildReverseMap()` emits zero `PROVIDERS.*` entries and `syncEnv()` cannot materialize a provider from environment variables. `docs/GETTING_STARTED.md:75-83` and `docs/FEATURES.md:17` promise a working Bedrock path via `BEDROCK_ENABLED` / `BEDROCK_MODEL` / `BEDROCK_AWS_REGION`; today that sequence yields `providers keys: [ 'azure', 'copilot', 'fal', 'openai' ]` and `bedrock present? false`.

## What Changes

- Add a `bedrock:` stub to the `providers:` block of `config.yaml`, alphabetically between `azure:` and `copilot:`, mirroring the existing `azure:` / `copilot:` stub shape, with `enabled: false` (disabled by default).
- Add an optional `base_url` field to `BedrockProviderConfigSchema` so the stub can address the AWS Bedrock Access Gateway (BAG), the AWS-developed OpenAI-compatible proxy.
- Route `createBedrockChatModel` through the OpenAI-compatible BAG endpoint when `base_url` is set, falling back to the existing native `ChatBedrockConverse` SDK path otherwise. `base_url` is validated against an https/http scheme allowlist.
- Replace the empty `ProvidersSchema` with a shaped object schema covering the known providers, still `.passthrough()` at the top level, so `buildReverseMap()` emits `PROVIDERS.*` entries and `syncEnv()` can materialize `providers.bedrock` from env vars.
- Document the region precedence and the BAG-vs-native decision in `config.yaml` and `docs/`.
- Add config-level regression tests that run the documented env-var sequence through `loadConfig()`.

No credentials are added to config. AWS credentials continue to resolve from `process.env` / the AWS credential chain.

## Capabilities

### New Capabilities

- `bedrock-provider-config`: The `bedrock:` provider stub in `config.yaml`, its disabled-by-default state, its `base_url` addressing of the AWS Bedrock Access Gateway, and the env-var materialization that makes it reachable at runtime.

### Modified Capabilities

- `aws-bedrock-provider`: The "Bedrock provider configuration" requirement gains an optional `base_url` field; the "Bedrock provider factory builds ChatBedrockConverse" requirement gains a BAG-routed branch that takes precedence when `base_url` is set.
- `config-system`: The "LLM Provider Configuration" requirement's provider set gains `bedrock`, and the loading pipeline's `syncEnv()` step gains the ability to materialize a provider block from env vars.

## Impact

- `config.yaml` — new `bedrock:` block in `providers:`
- `src/config/schemas/providers.js` — `base_url` on `BedrockProviderConfigSchema`; shaped `ProvidersSchema`
- `src/provider/bedrock.js` — BAG-routed branch in `createBedrockChatModel`
- `docs/GETTING_STARTED.md`, `docs/FEATURES.md` — document the stub, region precedence, and BAG path
- `tests/unit/config/providers.test.js`, `tests/unit/provider/bedrock.test.js`, `tests/integration/` — regression coverage
- No new dependencies. No change to `DROPPED_KEYS`, `applyDotPath`, or the loader's prefix allowlist.

## Non-goals

- Implementing or vendoring BAG itself; BAG stays an external, user-deployed proxy.
- Adding credential fields to config for any provider.
- Changing region resolution precedence (`BEDROCK_AWS_REGION` → `AWS_REGION`).
- Changing the `openai`, `azure`, `copilot`, or `fal` providers.
- Refactoring the loader's reverse-map machinery beyond what shaping `ProvidersSchema` requires.