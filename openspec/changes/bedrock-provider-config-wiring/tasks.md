# Tasks

## 1. Schema: base_url and a shaped ProvidersSchema

- [ ] 1.1 Add an optional `base_url` (`https`/`http` URL) to `BedrockProviderConfigSchema` in `src/config/schemas/providers.js` and verify with a unit test that an `https` value validates, an omitted value validates, and a `file://` value is rejected
- [ ] 1.2 Replace `ProvidersSchema = z.object({}).passthrough()` with a shaped object enumerating `azure`, `bedrock`, `copilot`, `fal`, `openai`, each `.default({})`, still `.passthrough()` at the top level, and verify with a unit test that each known provider validates and an unenumerated provider key still validates
- [ ] 1.3 Verify `buildReverseMap(ConfigSchema)` now emits `PROVIDERS.*` entries by asserting the map contains `BEDROCK_ENABLED`, `BEDROCK_MODEL`, `BEDROCK_AWS_REGION`, and `BEDROCK_BASE_URL`

## 2. Factory: route through the gateway when base_url is set

- [ ] 2.1 Branch `createBedrockChatModel` on `config.base_url` in `src/provider/bedrock.js` — set builds an OpenAI-compatible client pointed at that URL, unset keeps the existing `ChatBedrockConverse` — and verify with unit tests that both branches return the expected client type
- [ ] 2.2 Keep the region guard ahead of the branch so both paths require `BEDROCK_AWS_REGION` / `AWS_REGION`, and verify with a unit test that the gateway path throws the same clear error when neither is set
- [ ] 2.3 Verify the gateway path reads authentication only from the environment and never from the provider config, with a unit test asserting no credential field is read from `config`

## 3. Config: the disabled bedrock stub

- [ ] 3.1 Insert the `bedrock:` block into the `providers:` section of `config.yaml`, alphabetically between `azure:` and `copilot:`, with `enabled: false`, `type: bedrock`, `model`, `region`, `base_url`, `temperature: 0.4`, `maxTokens: -1`, `contextWindow: 200000`, and a `rateLimit` sub-block (`maxConcurrency: 4`, `maxRetries: 6`, `maxTokensMinute: 0`), and verify `loadConfig()` succeeds with the stub present
- [ ] 3.2 Verify the disabled stub does not become the active provider by asserting `getActiveProviderName(loadConfig())` still returns `"openai"` with no Bedrock env vars set
- [ ] 3.3 Document the region precedence and the BAG-vs-native decision in a comment on the `bedrock:` block, and verify the comment names `BEDROCK_AWS_REGION` / `AWS_REGION` and the gateway repository

## 4. Regression tests: the documented env-var sequence

- [ ] 4.1 Add a config-level regression test that runs the `docs/GETTING_STARTED.md:78-80` env-var sequence (`BEDROCK_ENABLED=true`, `BEDROCK_MODEL`, `BEDROCK_AWS_REGION`) through `loadConfig()` and verify it asserts `bedrock` is present with `enabled: true` and the expected model and region
- [ ] 4.2 Add a test asserting `syncEnv()` does not override an existing YAML provider key, and verify it passes
- [ ] 4.3 Verify the existing Bedrock unit and integration tests still pass unchanged

## 5. Docs

- [ ] 5.1 Update `docs/GETTING_STARTED.md` and `docs/FEATURES.md` to describe the `bedrock:` stub, its disabled-by-default state, the region precedence, and the BAG `base_url` path, and verify the documented env-var sequence runs as written against `loadConfig()`

## 6. Integration verification

- [ ] 6.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all three exit zero with maintained coverage

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.