# Proposal

## Why

Long-running subagent work currently blocks the orchestrator until it returns. An async subagent model lets the orchestrator delegate work, continue, and receive a completion notification asynchronously — improving throughput and responsiveness for parallelizable or long-running tasks. This mirrors deepagentsjs 1.16.0, which added experimental async subagents that notify the launching agent on completion.

## What Changes

- Add an experimental, gated `subAgentsAsync` config section (record keyed by agent name) with `graphId` (required), `url`, `headers`, `notifyParent`, and `mode` (`isolated`|`fork`). Defaults to empty so the feature is off by default.
- Add a `createAsyncSubagentDefinitions(config)` helper in `src/agent/deepAgents.js` that maps config into `AsyncSubAgent[]` shapes, and wire async definitions into the orchestrator's `subagents` array alongside the existing sync definitions.
- Surface async subagent completion notifications through the stream layer: detect notification messages carrying `lc_source: "async_subagent"` metadata and forward them to `streamingCallback` as a distinct `async_subagent_notification` event.
- Verify async task state (`asyncTasks` channel) survives checkpointing so completion state is retained across restarts.

## Capabilities

### New Capabilities
- `async-subagents`: Experimental async subagent delegation — launching background subagents that notify the launching agent on completion, with task state persisted across compaction and checkpointing, and completion notifications delivered through the stream layer.

### Modified Capabilities
- `subagent-definitions`: The subagent definition framework gains async subagent definitions built from `subAgentsAsync` config.

## Impact

- `src/config/schemas/subAgentsAsync.js` (new), `src/config/config.js`, `config.yaml`
- `src/agent/deepAgents.js` (`createAsyncSubagentDefinitions`, `createDeepAgentsOrchestrator`)
- `src/stream/consume.js` (notification detection + event forwarding)
- `tests/unit/deepAgents.test.js`, new stream test file
- No changes to the sync `subAgent` tool; no new remote server deployment.

## Non-goals

- No changes to the synchronous `subAgent` tool or its fan-out modes.
- No new remote Agent Protocol server deployment or hosting.
- No changes to TUI rendering beyond forwarding the notification event.
