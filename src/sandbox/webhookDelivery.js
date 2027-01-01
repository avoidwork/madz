import { createHmac } from "node:crypto";
import { logger } from "../shared/logger.js";
import { filterUrl } from "./urlFilter.js";
import { redactUrl } from "./notifyChannels.js";
import {
	WEBHOOK_DEFAULT_TIMEOUT,
	WEBHOOK_DEFAULT_MAX_ATTEMPTS,
} from "../config/schemas/webhooks.js";

/**
 * Webhook delivery for async subagent task notifications.
 *
 * This is a parallel notification path to deepagents' internal `notifyParent`
 * mechanism: when an async subagent task completes, fails, or enters a waiting
 * state, madz can POST a signed payload to operator-configured webhook
 * endpoints so external services (Slack, HTTP endpoints, alerting systems)
 * receive the result.
 *
 * Security posture:
 * - Every endpoint URL is validated against the outbound URL allowlist
 *   (`filterUrl`) at config load and again at delivery time — SSRF prevention.
 * - Payloads are signed with HMAC-SHA256 so receivers can verify authenticity.
 * - Secrets are resolved from the environment and never logged; URLs are
 *   redacted in logs via `redactUrl`.
 */

/**
 * Sign a raw request body with HMAC-SHA256.
 *
 * @param {string} body - The raw JSON body string to sign
 * @param {string} secret - The endpoint's signing secret
 * @returns {string} The signature in `sha256=<hex>` form
 */
export function signPayload(body, secret) {
	const digest = createHmac("sha256", secret).update(body).digest("hex");
	return `sha256=${digest}`;
}

/**
 * Build the delivery payload for a task event.
 *
 * The `id` doubles as an idempotency key (task + run + attempt) so receivers
 * can deduplicate retries.
 *
 * @param {object} event - The task event
 * @param {string} event.event - Event type: "completed" | "failed" | "waiting"
 * @param {string} [event.taskId] - The async task id
 * @param {string} [event.runId] - The run id
 * @param {string} [event.agentName] - The subagent name
 * @param {object} [event.details] - Arbitrary event details
 * @param {number} [attempt=1] - The delivery attempt number (for the idempotency key)
 * @returns {object} The normalized payload
 */
export function buildPayload(event, attempt = 1) {
	const taskId = String(event.taskId ?? "");
	const runId = String(event.runId ?? "");
	return {
		id: `${taskId}:${runId}:${attempt}`,
		event: event.event,
		taskId,
		runId,
		agentName: event.agentName ?? "",
		timestamp: new Date().toISOString(),
		details: event.details ?? {},
	};
}

/**
 * Validate configured webhook endpoint URLs against the outbound URL policy.
 *
 * Runs at config load rather than at call time: the set of URLs is fixed by
 * configuration, so validating once catches mistakes before any request and
 * prevents a bad entry from becoming an SSRF vector at runtime.
 *
 * A rejected endpoint is dropped from the returned map — it disables only that
 * endpoint and never throws, so one bad entry cannot take down config loading.
 *
 * @param {object} webhooksConfig - The `webhooks` config section
 * @param {object} [webhooksConfig.endpoints] - Named endpoint entries keyed by name
 * @param {string[]} [allowlist=[]] - Outbound URL allowlist
 * @returns {{ endpoints: object, rejected: string[] }} Valid endpoints and the names that were rejected
 */
export function validateWebhookEndpoints(webhooksConfig = {}, allowlist = []) {
	const endpoints = webhooksConfig.endpoints || {};
	const valid = {};
	const rejected = [];

	for (const [name, endpoint] of Object.entries(endpoints)) {
		const validation = filterUrl(endpoint?.url, allowlist);
		if (!validation.allowed) {
			// Never log the raw URL — it may carry a credential in its path.
			logger.warn(
				`[webhook] endpoint "${name}" rejected: ${validation.reason} (${redactUrl(endpoint?.url)})`,
			);
			rejected.push(name);
			continue;
		}
		valid[name] = endpoint;
	}

	return { endpoints: valid, rejected };
}

/**
 * Determine whether an endpoint subscribes to a given event.
 *
 * @param {object} endpoint - The endpoint config
 * @param {string[]} endpoint.events - Subscribed event types
 * @param {string} event - The event type to test
 * @returns {boolean} True if the endpoint should receive this event
 */
export function subscribesTo(endpoint, event) {
	const events = endpoint?.events ?? ["*"];
	return events.includes("*") || events.includes(event);
}

/**
 * Whether a delivery failure is retryable.
 *
 * Network errors, timeouts, 5xx responses, and 429 rate limits are transient
 * and worth retrying. Other 4xx responses are permanent client errors and are
 * not retried.
 *
 * @param {object} params - Failure descriptor
 * @param {number} [params.status] - HTTP status code, if a response was received
 * @param {boolean} [params.networkError] - True for network/timeout failures
 * @returns {boolean} True if the failure should be retried
 */
export function isRetryable({ status, networkError } = {}) {
	if (networkError) return true;
	if (status === undefined) return true;
	if (status === 429) return true;
	return status >= 500;
}

/**
 * Sleep for a number of milliseconds.
 *
 * @param {number} ms - Milliseconds to sleep
 * @param {Function} [sleep] - Sleep implementation override for tests
 * @returns {Promise<void>}
 */
function sleep(ms, sleep = (m) => new Promise((r) => setTimeout(r, m))) {
	return sleep(ms);
}

/**
 * Deliver a task event to all subscribed, validated webhook endpoints.
 *
 * Each endpoint is validated against the outbound URL allowlist, the payload
 * is signed with HMAC-SHA256, and the request is POSTed with an
 * `X-Webhook-Signature-256` header. Transient failures (5xx, network, timeout,
 * 429) are retried up to `maxAttempts` with exponential backoff; permanent
 * client errors (other 4xx) are not retried.
 *
 * @param {object} event - The task event (see `buildPayload`)
 * @param {object} config - The full madz config (reads `config.webhooks`)
 * @param {object} [options] - Runtime options
 * @param {Function} [options._fetch] - Transport override for tests
 * @param {Function} [options._sleep] - Sleep override for tests
 * @param {string[]} [options._allowlist] - Outbound URL allowlist override
 * @returns {Promise<{ ok: boolean, delivered: string[], failed: string[], skipped: string[] }>} Result
 */
export async function deliverWebhook(event, config, options = {}) {
	const webhooksConfig = config?.webhooks || {};
	if (webhooksConfig.enabled !== true) {
		return { ok: true, delivered: [], failed: [], skipped: [] };
	}

	const allowlist = options._allowlist ?? [];
	const { endpoints } = validateWebhookEndpoints(webhooksConfig, allowlist);

	const timeout = webhooksConfig.timeout || WEBHOOK_DEFAULT_TIMEOUT;
	const maxAttempts = webhooksConfig.maxAttempts || WEBHOOK_DEFAULT_MAX_ATTEMPTS;
	const doFetch = options._fetch || fetch;
	const doSleep = options._sleep || sleep;

	const delivered = [];
	const failed = [];
	const skipped = [];

	for (const [name, endpoint] of Object.entries(endpoints)) {
		if (!subscribesTo(endpoint, event.event)) {
			skipped.push(name);
			continue;
		}

		const payload = buildPayload(event);
		const body = JSON.stringify(payload);
		const headers = { "Content-Type": "application/json" };
		if (endpoint.secret) {
			headers["X-Webhook-Signature-256"] = signPayload(body, endpoint.secret);
		}

		let attempt = 0;
		let lastError = "";
		while (attempt < maxAttempts) {
			attempt += 1;
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), timeout);
			try {
				const resp = await doFetch(endpoint.url, {
					method: "POST",
					headers,
					body,
					signal: controller.signal,
				});
				clearTimeout(timeoutId);

				if (resp.ok) {
					logger.debug(`[webhook] delivered "${name}" event=${event.event} attempt=${attempt}`);
					delivered.push(name);
					lastError = "";
					break;
				}

				const retryable = isRetryable({ status: resp.status });
				lastError = `HTTP ${resp.status}`;
				logger.debug(
					`[webhook] delivery to "${name}" failed with HTTP ${resp.status} (attempt ${attempt}/${maxAttempts})`,
				);
				if (!retryable || attempt >= maxAttempts) break;
			} catch (err) {
				clearTimeout(timeoutId);
				const timedOut = controller.signal.aborted;
				lastError = timedOut ? `timed out after ${timeout}ms` : err.message;
				logger.debug(
					`[webhook] delivery to "${name}" failed: ${lastError} (attempt ${attempt}/${maxAttempts})`,
				);
				if (attempt >= maxAttempts) break;
			}

			// Exponential backoff before the next attempt: 1s, 2s, 4s, ...
			await doSleep(1000 * 2 ** (attempt - 1));
		}

		if (lastError) {
			logger.warn(
				`[webhook] endpoint "${name}" gave up after ${attempt} attempt(s): ${lastError} (${redactUrl(endpoint.url)})`,
			);
			failed.push(name);
		}
	}

	return { ok: failed.length === 0, delivered, failed, skipped };
}
