import { getNotificationMetadata } from "@langchain/core/messages";
import { createMiddleware } from "langchain";
import { logger } from "../shared/logger.js";
import { deliverWebhook } from "../sandbox/webhookDelivery.js";

/**
 * Webhook lifecycle hook for async subagent task notifications (issue #2918).
 *
 * The deepagents SDK delivers async subagent task outcomes (success, error,
 * timeout, cancelled, waiting) to the orchestrator as HumanMessages marked
 * with notification metadata (`additional_kwargs.lc_source === "async_subagent"`,
 * `lc_data` = TaskEvent). This middleware observes the model-call message
 * window, maps each new terminal outcome to a webhook event, and delivers it
 * fire-and-forget via `deliverWebhook`.
 *
 * Detection mirrors the SDK's own reader: the public `getNotificationMetadata`
 * API, with the deprecated `additional_kwargs.deepagents_notification` key as
 * fallback. Malformed events are skipped, never thrown.
 *
 * Sync (inline) subagents complete inside the SDK-internal task tool with no
 * emission point; this hook covers the async subagent lifecycle only.
 */

/**
 * Map an async subagent task status to a webhook event type.
 *
 * @param {string} status - The TaskEvent status (`success` | `error` | `timeout` | `cancelled` | `waiting`)
 * @returns {"completed" | "failed" | "waiting" | null} The webhook event, or null for unknown statuses
 */
export function mapTaskStatus(status) {
	switch (status) {
		case "success":
			return "completed";
		case "error":
		case "timeout":
		case "cancelled":
			return "failed";
		case "waiting":
			return "waiting";
		default:
			return null;
	}
}

/**
 * Extract the task event carried by a message, if any.
 *
 * Reads the SDK's public notification metadata first
 * (`getNotificationMetadata(message)?.source === "async_subagent"`), falling
 * back to the deprecated `additional_kwargs.deepagents_notification` key when
 * metadata is absent — the same resolution order the SDK itself uses.
 *
 * @param {Object} message - A LangChain message
 * @returns {{ taskId: string, runId: string, agentName: string, status: string } | null}
 *   The normalized task event, or null when the message carries no notification
 */
export function extractTaskEvent(message) {
	const metadata = getNotificationMetadata(message);
	const raw =
		(metadata?.source === "async_subagent" ? metadata.data : undefined) ??
		message?.additional_kwargs?.deepagents_notification;
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const taskId = raw.task_id;
	const status = raw.status;
	if (typeof taskId !== "string" || taskId.length === 0) return null;
	if (typeof status !== "string" || status.length === 0) return null;
	return {
		taskId,
		runId: typeof raw.run_id === "string" ? raw.run_id : "",
		agentName: typeof raw.agent_name === "string" ? raw.agent_name : "",
		status,
	};
}

/**
 * Create the webhook notification middleware.
 *
 * Scans each model-call request's message window for async subagent task
 * notifications and delivers each new outcome to the configured webhook
 * endpoints. Delivery is fire-and-forget: the request path never awaits it,
 * and failures are logged, never propagated.
 *
 * Dedup is a bounded per-process Set keyed `taskId:runId:event` — the same
 * notification can be observed by multiple hooks and across turns; each
 * outcome is delivered at most once per process.
 *
 * @param {Object} options - Middleware options
 * @param {Object} options.config - Resolved madz config (reads `config.webhooks`, `config.api?.allowlist`)
 * @param {Function} [options.deliver] - Delivery function override for tests (defaults to `deliverWebhook`)
 * @returns {Object} The langchain middleware
 */
export function createWebhookNotifyMiddleware(options = {}) {
	const config = options.config ?? {};
	const deliver = options.deliver ?? deliverWebhook;
	const delivered = new Set();

	return createMiddleware({
		name: "WebhookNotify",
		async wrapModelCall(request, handler) {
			const messages = request?.messages ?? [];
			for (const message of messages) {
				const event = extractTaskEvent(message);
				if (!event) continue;

				const webhookEvent = mapTaskStatus(event.status);
				if (!webhookEvent) {
					logger.debug(
						{ taskId: event.taskId, status: event.status },
						"[webhook] Skipping notification with unknown status",
					);
					continue;
				}

				const key = `${event.taskId}:${event.runId}:${webhookEvent}`;
				if (delivered.has(key)) continue;
				// Mark before any await so concurrent observations cannot race.
				delivered.add(key);

				const payload = {
					event: webhookEvent,
					taskId: event.taskId,
					runId: event.runId,
					agentName: event.agentName,
				};
				logger.debug(
					{ taskId: event.taskId, event: webhookEvent },
					"[webhook] Delivering async subagent notification",
				);
				// Fire-and-forget: delivery failures are logged, never propagated
				// into the model-call path.
				Promise.resolve(
					deliver(payload, config, { _allowlist: config.api?.allowlist ?? [] }),
				).catch((err) => {
					logger.warn({ taskId: event.taskId, error: err?.message }, "[webhook] Delivery failed");
				});
			}
			return handler(request);
		},
	});
}
