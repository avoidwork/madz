import { logger } from "../shared/logger.js";
import { filterUrl } from "../sandbox/urlFilter.js";
import { redactUrl } from "../sandbox/notifyChannels.js";

/**
 * Async subagent validation and definition building (issue #2921).
 *
 * The `subAgentsAsync` config section declares remote Agent Protocol subagents
 * the orchestrator may launch in the background. The deepagents SDK owns
 * dispatch (it auto-detects async entries by `graphId` and auto-wires
 * `createAsyncSubAgentMiddleware`); this module hardens what happens before
 * dispatch: semantic validation of each entry at startup, fail-soft
 * log-and-skip of invalid entries (mirroring `loadCompiledGraphs`), and a
 * governance warning — async subagents run remotely, so in-process governance
 * (TOOL_CLASSIFICATIONS, sandbox.permissions, skills middleware) does not
 * apply and the remote server's own auth/permissions govern.
 *
 * Security posture:
 * - Every configured `url` is validated against the outbound URL allowlist
 *   (`filterUrl` + `api.allowlist`) at startup — the same policy as webhook
 *   endpoint validation. An empty allowlist permits any http/https URL.
 * - `graphId` is validated non-empty. No local registry check is performed:
 *   remote graphs live on remote servers, which own their graph registries.
 * - Warnings redact URLs (origin only) so credentials in URLs never reach logs.
 */

/**
 * Validate the configured `subAgentsAsync` entries.
 *
 * Each entry must have a non-empty string `graphId`; a configured `url` must
 * pass the outbound URL allowlist (`api.allowlist`, empty = scheme check
 * only). Invalid entries are logged as warnings and skipped — validation never
 * throws. When at least one valid entry remains, a governance warning is
 * emitted once.
 *
 * @param {Object} config - Resolved config object (reads `subAgentsAsync` and
 *   `api.allowlist`)
 * @returns {Object[]} Validated `subAgentsAsync` entries, each paired with its
 *   name as `{ name, entry }`
 */
export function validateAsyncSubagentEntries(config) {
	const entries = config?.subAgentsAsync ?? {};
	const allowlist = config?.api?.allowlist ?? [];
	const valid = [];

	for (const [name, entry] of Object.entries(entries)) {
		const graphId = entry?.graphId;
		if (typeof graphId !== "string" || graphId.length === 0) {
			logger.warn(
				{ asyncSubagent: name },
				`[asyncSubagents] Skipping "${name}": graphId must be a non-empty string`,
			);
			continue;
		}

		if (entry.url !== undefined) {
			const validation = filterUrl(entry.url, allowlist);
			if (!validation.allowed) {
				logger.warn(
					{ asyncSubagent: name, url: redactUrl(entry.url), reason: validation.reason },
					`[asyncSubagents] Skipping "${name}": url rejected (${validation.reason})`,
				);
				continue;
			}
		}

		valid.push({ name, entry });
	}

	if (valid.length > 0) {
		logger.warn(
			{ asyncSubagents: valid.map((v) => v.name) },
			"[asyncSubagents] Async subagents run remotely: in-process governance " +
				"(tool classifications, sandbox permissions, skills middleware) does not " +
				"apply — the remote Agent Protocol server's own auth/permissions govern",
		);
	}

	return valid;
}

/**
 * Build async subagent definitions from the `subAgentsAsync` config section.
 *
 * Each entry describes a remote Agent Protocol subagent the orchestrator may
 * launch in the background. The deepagents library auto-detects async entries
 * by the presence of `graphId` and auto-wires `createAsyncSubAgentMiddleware`.
 * Async definitions must not carry `tools`/`middleware`/`model` — they are
 * remote and run on their own server. Entries are validated first
 * (`validateAsyncSubagentEntries`); invalid entries are logged and skipped.
 *
 * @param {Object} config - Resolved config object
 * @returns {Object[]} Array of async subagent definitions (empty when unconfigured)
 */
export function createAsyncSubagentDefinitions(config) {
	const valid = validateAsyncSubagentEntries(config);
	return valid.map(({ name, entry }) => {
		const definition = {
			name,
			description: `Async subagent ${name}`,
			graphId: entry.graphId,
		};
		if (entry.url !== undefined) definition.url = entry.url;
		if (entry.headers !== undefined) definition.headers = entry.headers;
		if (entry.notifyParent !== undefined) definition.notifyParent = entry.notifyParent;
		if (entry.mode !== undefined) definition.mode = entry.mode;
		return definition;
	});
}
