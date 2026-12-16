# Tasks

## 1. Config Surface

- [x] 1.1 Add `src/config/schemas/subAgentsAsync.js` defining a record schema keyed by agent name with `graphId` (required string), `url` (optional string), `headers` (optional record of strings), `notifyParent` (optional boolean), and `mode` (optional enum `isolated`|`fork`), defaulting to `{}`. Verify the schema imports and validates via a unit test.
- [x] 1.2 Register `subAgentsAsync` in `src/config/config.js` `ConfigSchema` and add a commented `subAgentsAsync:` section to `config.yaml`. Verify `loadConfig()` returns an empty `subAgentsAsync` object by default and does not throw.

## 2. Async Subagent Definitions

- [x] 2.1 Add an exported `createAsyncSubagentDefinitions(config)` helper in `src/agent/deepAgents.js` that maps `config.subAgentsAsync` into `AsyncSubAgent[]` shapes (name, description, graphId, and optional url/headers/notifyParent/mode). Verify the helper returns an empty array when config is empty and correct shapes when configured.
- [x] 2.2 Wire async definitions into `createDeepAgentsOrchestrator` by combining sync and async definitions into the `subagents` array passed to `createDeepAgent`. Verify the orchestrator still constructs successfully with empty async config and existing sync tests pass.

## 3. Stream Notification Delivery

- [x] 3.1 In `src/stream/consume.js`, detect messages carrying notification metadata with source `async_subagent` (via `getNotificationMetadata` from `@langchain/core/messages`) and forward them to `streamingCallback` as a distinct `async_subagent_notification` event carrying the task event payload. Verify a unit test asserts the event is emitted.
- [x] 3.2 Ensure ordinary human messages without `async_subagent` metadata are not treated as notifications and continue to be skipped. Verify a unit test asserts no `async_subagent_notification` event is emitted for a plain human message.

## 4. Tests

- [x] 4.1 Add unit tests in `tests/unit/deepAgents.test.js` for `createAsyncSubagentDefinitions` (empty config, configured shapes). Verify the tests pass.
- [x] 4.2 Add a unit test file for the stream notification handling in `tests/unit/stream/consume.test.js` covering notification forwarding and non-notification skipping. Verify the tests pass.

## Workflow follow-up

- Archive the change after implementation and verification.
- Update the PR title and description.
- Post the audit results comment.
