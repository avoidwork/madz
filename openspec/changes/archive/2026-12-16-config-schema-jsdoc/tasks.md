# Tasks

## 1. Audit & Annotate providers.js

- [x] 1.1 Add JSDoc blocks to `RateLimitSchema`, `SearchConfigSchema`, `OpenaiProviderConfigSchema`, `CopilotProviderConfigSchema`, `AzureProviderConfigSchema`, `BedrockProviderConfigSchema`, `ProvidersSchema`, `GraphProviderSchema`, `ImapProviderSchema`, `EmailProviderSchema`, `EmailConfigSchema`, and `CalendarConfigSchema` in `src/config/schemas/providers.js`, and verify via `git diff` that only comment lines were added.

## 2. Annotate agent.js and notify.js

- [x] 2.1 Add JSDoc blocks to `DecisionSchema` and `AgentSchema` in `src/config/schemas/agent.js`, and verify via `git diff` that only comment lines were added.
- [x] 2.2 Add JSDoc blocks to `NOTIFY_DEFAULT_TIMEOUT` and `NOTIFY_MAX_MESSAGE_CHARS` in `src/config/schemas/notify.js`, and verify via `git diff` that only comment lines were added.

## 3. Annotate single-schema files

- [x] 3.1 Add a JSDoc block to the exported schema constant in each of `telemetry.js`, `memory.js`, `persistence.js`, `sql.js`, `nosql.js`, `schedules.js`, `image.js`, `sandbox.js`, `tui.js`, `subAgentsTemperature.js`, and `subAgentsReasoning.js` in `src/config/schemas/`, and verify via `git diff` that only comment lines were added.

## 4. Verification

- [x] 4.1 Run lint (`npm run lint`) and verify it passes.
- [x] 4.2 Run the config-related tests and verify they pass.
