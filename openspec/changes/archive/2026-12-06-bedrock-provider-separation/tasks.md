# Tasks

## 1. Shared provider infrastructure

- [ ] 1.1 Create `src/provider/shared.js` exporting `getSharedTokenBudget`, `resetTokenBudget`, `getRetryDelayMs`, and `DEFAULT_RETRY_AFTER_MS`, moved from `openai.js`, and verify the module loads and exports all four symbols
- [ ] 1.2 Update `src/provider/openai.js` to import these helpers from `shared.js` and re-export them for backward compatibility, and verify `npm run test` passes for the openai provider tests
- [ ] 1.3 Update `src/provider/bedrock.js` to import `getSharedTokenBudget` from `shared.js`, and verify the bedrock unit tests pass
- [ ] 1.4 Update `src/provider/azure.js` to import `getSharedTokenBudget` from `shared.js`, and verify the azure unit tests pass
- [ ] 1.5 Update `src/provider/tokenBudgetMiddleware.js` to import `getSharedTokenBudget`, `getRetryDelayMs`, and `DEFAULT_RETRY_AFTER_MS` from `shared.js`, and verify the token budget middleware tests pass
- [ ] 1.6 Update `src/tui/inputArea.js` to import `getSharedTokenBudget` from `shared.js`, and verify the TUI input area tests pass

## 2. Bedrock provider independence

- [ ] 2.1 Remove the `type === "bedrock"` dispatch from `createChatModel()` in `src/provider/openai.js`, and verify no test asserts Bedrock is dispatched from `createChatModel`
- [ ] 2.2 Wire Bedrock through its own provider path so an active `bedrock` provider is created via `createBedrockChatModel`, and verify the orchestrator creates a Bedrock model for a bedrock active provider
- [ ] 2.3 Verify `src/provider/openai.js` no longer exports `getSharedTokenBudget`, `resetTokenBudget`, `getRetryDelayMs`, or `DEFAULT_RETRY_AFTER_MS` once all consumers import from `shared.js`

## 3. Config schema and env-var materialization

- [ ] 3.1 Wire `ProvidersSchema` so `buildReverseMap()` emits `PROVIDERS.*` entries for the bedrock provider, and verify a unit test asserts `PROVIDERS.BEDROCK_MODEL` maps to `providers.bedrock.model`
- [ ] 3.2 Add a config-level regression test that runs `BEDROCK_ENABLED=true`, `BEDROCK_MODEL=us.anthropic.claude-sonnet-4-6`, and `BEDROCK_AWS_REGION=us-east-1` through `loadConfig()` and asserts the bedrock provider is materialized and active
- [ ] 3.3 Add a disabled-by-default `bedrock:` stub to `config.yaml` (after `azure:`, before `copilot:`), and verify the stub does not become the active provider by default

## 4. Docs

- [ ] 4.1 Add a Bedrock section to `docs/GETTING_STARTED.md` describing the env-var sequence, credential precedence, and required IAM permissions
- [ ] 4.2 Add a Bedrock section to `docs/FEATURES.md` describing the env-var sequence, credential precedence, and required IAM permissions

## 5. Verification

- [ ] 5.1 Run `npm run test` and verify all tests pass
- [ ] 5.2 Run `npm run lint` and verify no lint errors
- [ ] 5.3 Run `npm run coverage` and verify coverage is maintained
