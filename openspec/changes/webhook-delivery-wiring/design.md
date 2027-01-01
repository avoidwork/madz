# Design

## Context

See proposal.md — Why. Current state: `src/sandbox/webhookDelivery.js` exports `deliverWebhook`,
`validateWebhookEndpoints`, `subscribesTo`, `signPayload`, `buildPayload`, `isRetryable` — all
unit-tested, zero production callers. The `webhooks` config section (enabled, timeout, maxAttempts,
endpoints) is wired into `ConfigSchema` but read nowhere outside the module.

The event source was investigated in the deepagents SDK (node_modules/deepagents, 1.18.x):

- The only subagent lifecycle with terminal states matching the webhook schema
  (`completed`/`failed`/`waiting`) is the **async subagent middleware**
  (`createAsyncSubAgentMiddleware`), auto-wired by `createDeepAgent` when a subagent definition
  carries `graphId`. madz builds those definitions from `subAgentsAsync` in
  `createAsyncSubagentDefinitions` (src/agent/deepAgents.js).
- Terminal outcomes reach the orchestrator as **task notification messages** in its message
  stream, via two SDK paths: the push path (`parentNotifierMiddleware` → `notifyParent` → a new
  run on the parent thread) and the pull path (the async middleware's `beforeAgent`/`beforeModel`/
  `afterModel` hooks polling remote tasks). Both inject a HumanMessage marked with
  `addNotificationMetadata`: `additional_kwargs.lc_source === "async_subagent"` and
  `additional_kwargs.lc_data` = TaskEvent `{ task_id, agent_name, status, run_id? }`, where
  `status ∈ {success, error, timeout, cancelled, waiting}`.
- madz already reads this contract in `src/stream/consume.js` (emits
  `async_subagent_notification` stream events) via the public `getNotificationMetadata` from
  `@langchain/core/messages`.
- Sync (inline) subagents complete inside the SDK-internal `task` tool with no emission point;
  hooking them would require monkey-patching SDK internals.

- Sync (inline) subagents dispatched through the SDK's internal task tool have no terminal-state
  emission point; this capability covers the async subagent lifecycle only. This is a documented
  limitation, not a gap to be papered over with SDK patching.

## Goals / Non-Goals

**Goals:**

- One reliable, SDK-contract-based emission point for webhook delivery.
- Zero behavior change when `webhooks.enabled` is false (default).
- Delivery failures isolated from agent runs; secrets and URLs never logged raw.

**Non-Goals:**

- Sync-subagent lifecycle events (no emission point exists — documented limitation).
- Changes to the delivery module, the `webhooks` schema, or config keys.
- Cross-restart delivery dedup persistence.

## Decisions

### D1: Hook point — orchestrator middleware observing the message window

A new middleware `src/agent/webhookNotifyMiddleware.js`, registered in
`createDeepAgentsOrchestrator`'s middleware stack, scans each model-call request's message window
for async-subagent notification messages and invokes `deliverWebhook` per new outcome.

- Detection mirrors the SDK's own reader: `getNotificationMetadata(message)` with
  `source === "async_subagent"`, falling back to the deprecated
  `additional_kwargs.deepagents_notification` key when metadata is absent.
- Status mapping: `success`→`completed`; `error`/`timeout`/`cancelled`→`failed`;
  `waiting`→`waiting`. Unknown statuses are skipped with a debug log.
- Alternative considered: hooking `src/stream/consume.js` (already detects notifications for the
  TUI). Rejected — consume.js is a presentation-layer consumer used by the CLI/TUI/web entry
  paths; the ACP server and programmatic `dispatchProvider` callers bypass it, so delivery would
  be entry-point-dependent. The middleware observes the graph itself, entry-point-independent.
- Alternative considered: wrapping the SDK's async tools. Rejected — the tools are SDK-internal;
  the notification stream is the SDK's documented public contract for task outcomes.

### D2: Fire-and-forget delivery

The middleware does not await delivery in the request path. It kicks off `deliverWebhook` and
attaches a `.catch` that logs via the pino structured logger. Rationale: webhook endpoints are
external and slow (the delivery module itself allows timeout × maxAttempts × backoff); awaiting
would couple orchestrator latency to third-party uptime. The delivery module owns timeout/retry;
the middleware owns error isolation. No `console.log`, no silent catch (AGENTS.md §1.1).

### D3: Registration gate

The middleware is registered only when `config.webhooks?.enabled === true`. When disabled, the
stack is byte-identical to today. `deliverWebhook` also re-checks the toggle defensively (existing
module behavior), so a stale registration can never deliver.

### D4: Dedup — bounded per-process Set

Key: `${taskId}:${runId}:${event}`. The same notification can be observed by multiple hooks
(beforeAgent, beforeModel, afterModel) and re-observed across turns; the Set guarantees one
delivery per outcome per process. Growth is bounded by distinct task outcomes per process
lifetime — acceptable for a CLI harness; documented as a trade-off. Alternative considered:
persisting dedup state — rejected (YAGNI; retries within the delivery module already carry the
idempotency key in the payload `id`).

### D5: Allowlist source — `api.allowlist`

madz has no dedicated global outbound allowlist; the `api` tool's `api.allowlist` is the existing
outbound URL policy source (`filterUrl(url, allowlist)`). The hook passes
`config.api?.allowlist ?? []` as `deliverWebhook`'s `_allowlist` option, so delivery-time
validation enforces the same policy. An empty allowlist means scheme-only validation (http/https),
matching `filterUrl` semantics and the notify module's precedent.

### D6: Startup validation

`createDeepAgentsOrchestrator` calls `validateWebhookEndpoints(config.webhooks, allowlist)` next
to the existing email-provider validation block, logging rejected endpoint names (redacted URLs —
existing module behavior). The call never throws; it runs even when disabled so operators see
misconfiguration early.

### D7: Concurrency

Concurrent completions are independent: each notification maps to its own `deliverWebhook` call;
the dedup Set is only mutated synchronously before any await, so no interleaving corruption. The
delivery module's per-endpoint loop is already sequential within one call.

## Risks / Trade-offs

- [SDK marks the notification shape experimental] → Detection uses the public
  `getNotificationMetadata` API plus the deprecated-key fallback, mirroring the SDK's own reader;
  malformed events are skipped, never thrown. A future SDK rename degrades to "no delivery", not a
  crash.
- [Middleware observes the full message window each model call] → Scan is O(messages) per call,
  cheap relative to the model call itself; dedup Set prevents repeat work.
- [Unbounded dedup Set growth] → Bounded by distinct outcomes per process; a CLI harness process
  lifetime bounds it in practice. Documented.
- [Fire-and-forget hides delivery failures from the run] → Failures are logged at warn level with
  redacted URLs; the delivery result is also returned for programmatic callers/tests.
- [Sync subagents get no webhooks] → Documented limitation per the issue's explicit guidance; a
  partial wiring with a documented limitation beats a fragile SDK patch.

## Migration Plan

No migration. The feature is opt-in (`webhooks.enabled` defaults to false); with the toggle off,
behavior is identical to before. Rollback = disable the toggle or revert the PR.