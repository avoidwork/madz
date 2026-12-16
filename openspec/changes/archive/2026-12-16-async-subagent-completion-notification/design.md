# Design

## Context

See proposal.md - Why. The madz project depends on `deepagents@1.17.3`, which already ships `createAsyncSubAgentMiddleware` and auto-wires it when `AsyncSubAgent` entries (identified by the presence of a `graphId` field) are placed in the `subagents` array passed to `createDeepAgent`. The library separates async subagents from inline sync subagents, adds the `start_async_task`/`check_async_task`/`update_async_task`/`cancel_async_task`/`list_async_tasks` tools, persists task state in an `asyncTasks` reduced state channel, and notifies the launching agent on completion via a notification message carrying `lc_source: "async_subagent"` metadata.

## Goals / Non-Goals

- **Goals**: Wire the library's async subagent support into madz, gated and experimental; surface completion notifications through the stream layer; verify task state survives checkpointing.
- **Non-Goals**: No changes to the sync `subAgent` tool; no new remote Agent Protocol server deployment; no TUI rendering changes beyond forwarding the notification event.

## Decisions

### 1. Leverage the library's async subagent middleware rather than reimplementing

The deepagents library already provides the full async task lifecycle (launch, check, update, cancel, list) and the completion-notification contract. Reimplementing this would duplicate substantial, upstream-maintained logic. **Alternative considered**: building a custom async task manager — rejected as redundant and divergent from upstream.

### 2. Gate the feature behind a `subAgentsAsync` config section

The feature is experimental per the upstream precedent, so it must be off by default. A config record keyed by agent name (mirroring `subAgentsTemperature`/`subAgentsReasoning`) keeps the surface consistent with existing per-agent config. **Alternative considered**: an always-on flag — rejected; would change default behavior.

### 3. Add `createAsyncSubagentDefinitions(config)` as a separate exported helper

Keeping the async builder separate from `createSubagentDefinitions` preserves the existing signature and return shape, so existing sync subagent tests remain valid. The orchestrator combines both arrays into the `subagents` argument; the library auto-detects async entries by `graphId`. **Alternative considered**: extending `createSubagentDefinitions` to emit async entries — rejected; would break its contract and existing tests.

### 4. Detect notifications via `getNotificationMetadata` from `@langchain/core/messages`

The library marks completion notifications with `lc_source: "async_subagent"` metadata. `getNotificationMetadata` is the canonical accessor. The stream consumer detects these and forwards them as a distinct `async_subagent_notification` event instead of skipping them as ordinary human messages. **Alternative considered**: matching on `additional_kwargs.deepagents_notification` — rejected; the metadata accessor is the documented, non-deprecated contract.

### 5. Preserve the orchestrator's custom state schema

madz overrides the orchestrator state schema with `{ messages: MessagesValue }`. The async middleware declares its own `asyncTasks` reduced channel; `createDeepAgent` merges middleware state schemas over the base, so the custom `messages` override does not clobber `asyncTasks`. The checkpointer persists the merged state, so task state survives restarts.

## Risks / Trade-offs

- [Async subagents require a remote Agent Protocol server] → The feature is gated; without `subAgentsAsync` config no async tools are registered and behavior is unchanged.
- [Notification detection could misclassify messages] → Detection is restricted to messages carrying `lc_source: "async_subagent"`; ordinary human messages are unaffected.
- [Custom state schema could clobber `asyncTasks`] → Verified the library merges middleware state schemas; the `messages` override is additive.

## Migration Plan

- Deploy: config-gated, off by default. No migration needed.
- Rollback: remove the `subAgentsAsync` config section; the orchestrator reverts to sync-only behavior.

## Open Questions

None.
