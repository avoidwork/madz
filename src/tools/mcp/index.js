import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { loadConfig } from "../../config/loader.js";
import { logger } from "../../shared/logger.js";
import { readResponseStore } from "../../mcp/authProvider.js";
import { getPollInFlight, pollForAuthorization } from "../../mcp/authPoll.js";
import { auth as sdkAuth } from "@modelcontextprotocol/client";

/**
 * Start polling for the callback's authorization code in the background (the
 * MCP equivalent of Copilot's `pollForToken`). Single-flight per provider, so
 * repeated `auth` calls share one loop and report one result. Failures are
 * logged, never thrown. The outcome (server, `ok`, `error`) is reported to
 * `options.onAuthComplete` on both success and failure.
 * @param {object} provider - The OAuth provider instance.
 * @param {object} [options] - Runtime options
 * @param {Function} [options.authFn] - The SDK `auth` function
 * @param {object} [options.pollOptions] - Overrides for `pollForAuthorization`
 * @param {Function} [options.onAuthComplete] - Called with `{ server, ok, error? }` when the poll ends
 * @returns {void}
 */
function startBackgroundPoll(provider, options = {}) {
	if (getPollInFlight(provider)) return;
	const server = provider._serverName;
	const report = (result) => {
		try {
			options.onAuthComplete?.({ server, ...result });
		} catch (err) {
			logger.warn(`[mcp] OAuth completion callback failed: ${err.message}`);
		}
	};
	pollForAuthorization(provider, { authFn: options.authFn, ...options.pollOptions })
		.then((result) => {
			if (!result.ok) logger.warn(`[mcp] OAuth polling ended: ${result.error}`);
			report(result);
		})
		.catch((err) => {
			logger.warn(`[mcp] OAuth polling failed: ${err.message}`);
			report({ ok: false, error: err.message });
		});
}

/**
 * Well-known path for RFC 8414 OAuth authorization server metadata.
 * @type {string}
 */
const OAUTH_AUTHORIZATION_SERVER_WELL_KNOWN = "/.well-known/oauth-authorization-server";

/**
 * Well-known path for OIDC discovery metadata.
 * @type {string}
 */
const OIDC_DISCOVERY_WELL_KNOWN = "/.well-known/openid-configuration";

/**
 * Default path to the MCP OAuth token store, keyed by server name.
 * Derived from the immutable application root (`config.appPath`) so it is
 * independent of the process working directory.
 */
const DEFAULT_TOKEN_STORE = join(loadConfig().appPath, "memory", "mcp_auth.json");

/**
 * Zod schema for the `mcp` tool.
 *
 * A single flat object with an `action` enum (`list` | `tokens` | `endpoints`
 * | `auth` | `status`) so the serialized JSON schema is a plain object rather
 * than a top-level `oneOf`. Per-action requirements are enforced in
 * `superRefine`; madz's own dispatch still branches on `action`. This keeps
 * every provider (including GitHub Copilot, which rejects top-level `oneOf`
 * tool schemas) happy.
 *
 * `server` is optional only for `action: "list"` and is required for
 * `action: "tokens"`, `action: "endpoints"`, `action: "auth"`, and
 * `action: "status"` — there is no use case for operating on every service at
 * once, so each of these must name the server.
 *
 * @type {z.ZodEffects<z.ZodObject, {action: "list" | "tokens" | "endpoints" | "auth" | "status"} & {server?: string}, unknown>}
 */
export const McpToolSchema = z
	.object({
		action: z
			.enum(["list", "tokens", "endpoints", "auth", "status"])
			.describe(
				"Action to perform: list configured MCP servers and their tools, retrieve access tokens / auth status for a server, discover OAuth endpoints, run the OAuth lifecycle, or derive auth state",
			),
		server: z
			.string()
			.optional()
			.describe(
				"Server name to limit the action to. Optional for 'list' (defaults to all servers); required for 'tokens', 'endpoints', 'auth', and 'status'.",
			),
		code: z
			.string()
			.optional()
			.describe(
				"The authorization code captured from the callback URL, used to complete the OAuth token exchange for the browser flow",
			),
	})
	.superRefine((data, ctx) => {
		// 'tokens', 'endpoints', 'auth', and 'status' must name a server — there
		// is no use case for operating on every service at once.
		if (["tokens", "endpoints", "auth", "status"].includes(data.action) && !data.server) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["server"],
				message: `server is required when action is '${data.action}'`,
			});
		}
	});

/**
 * Enumerate the configured MCP servers and their runtime-discovered tools.
 * Reads the `mcp` config key, surfaces each server's transport/connection
 * details, and lists the tools the MCP adapter discovered for that server
 * (matching on the `<server>_` name prefix used at registration).
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @param {object} [options] - Runtime options
 * @param {object} [options.mcpConfig] - The `mcp` config record of named servers
 * @param {object[]} [options.mcpAdapters] - The MCPAdapter instances, one per server
 * @returns {Promise<Record<string, object>>} A map of server name to its summary
 */
export async function mcpListImpl(input, options = {}) {
	const { server } = input;
	const mcpConfig = options.mcpConfig || {};
	const adapters = options.mcpAdapters || [];

	const entries = Object.entries(mcpConfig);
	const filtered = server ? entries.filter(([name]) => name === server) : entries;

	const result = {};
	for (const [name, config] of filtered) {
		const { transport, command, args, url, headers, authProvider, agents } = config;
		const summary = { transport };

		if (command) summary.command = command;
		if (args) summary.args = args;
		if (url) summary.url = url;
		if (headers) summary.headers = headers;
		if (authProvider) summary.authProvider = authProvider;
		if (agents) summary.agents = agents;

		summary.tools = [];
		// Each configured server has its own adapter, so find the one that
		// serves this server name.
		const adapter = adapters.find((a) => a.config?.servers?.[name]);
		if (!adapter) {
			summary.error = "MCP adapter is unavailable.";
		} else {
			try {
				const discovered = await adapter.listTools();
				summary.tools = discovered.map((t) => t.name);
			} catch (err) {
				summary.error = err.message;
			}
		}

		result[name] = summary;
	}

	return result;
}

/**
 * Retrieve the access token and auth status for a single named MCP server.
 * Reads the persisted token store (`memory/mcp_auth.json`) keyed by server
 * name and reports whether a token entry exists, whether the access token is
 * present and valid (not expired), the access token value, whether a refresh
 * token is present, and the `expires_at`/`expires_in` when available.
 *
 * The access token value is surfaced only when explicitly requested and is
 * never logged at the structured-log level.
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @param {object} [options] - Runtime options
 * @param {string} [options.tokenStorePath] - Path to the token store file (default: `memory/mcp_auth.json`)
 * @returns {Promise<object>} A structured report of the server's auth status
 */
export async function mcpTokensImpl(input, options = {}) {
	const { server } = input;
	const tokenStorePath = options.tokenStorePath || DEFAULT_TOKEN_STORE;

	let store = {};
	try {
		const data = await readFile(tokenStorePath, "utf-8");
		store = JSON.parse(data);
	} catch (err) {
		// Missing or malformed token store — treat as no tokens, but log so the
		// failure is not silent.
		logger.debug(`Failed to read MCP token store ${tokenStorePath}: ${err.message}`);
		return {
			server,
			present: false,
			valid: false,
			accessToken: undefined,
			hasRefreshToken: false,
			expiresAt: undefined,
			expiresIn: undefined,
		};
	}

	const entry = store?.[server];
	if (!entry) {
		return {
			server,
			present: false,
			valid: false,
			accessToken: undefined,
			hasRefreshToken: false,
			expiresAt: undefined,
			expiresIn: undefined,
		};
	}

	const accessToken = entry.access_token;
	const hasRefreshToken = Boolean(entry.refresh_token);
	const expiresAt = entry.expires_at;
	const expiresIn = entry.expires_in;

	// Mirror `authProvider._isExpired`: use `expires_at` (epoch seconds) or
	// `expires_in` (seconds from `issued_at`) when present. When neither is
	// available the token is treated as not expired.
	let valid = Boolean(accessToken);
	if (valid && expiresAt) {
		valid = Date.now() / 1000 < expiresAt;
	} else if (valid && expiresIn) {
		valid = Date.now() / 1000 < (entry.issued_at ?? 0) + expiresIn;
	}

	return {
		server,
		present: true,
		valid,
		accessToken,
		hasRefreshToken,
		expiresAt,
		expiresIn,
	};
}

/**
 * Discover and surface the OAuth endpoints for a single named MCP server.
 *
 * Fetches `/.well-known/oauth-authorization-server` (RFC 8414) for the named
 * server's origin, falling back to OIDC discovery
 * (`/.well-known/openid-configuration`) when the first is absent. The
 * discovery URL is validated to be within the configured server's origin
 * (SSRF guard) and the response shape is validated (both `authorization_endpoint`
 * and `token_endpoint` present and valid URLs).
 *
 * Discovery is surfaced through the tool layer so the agent can see and verify
 * the endpoints; no provider-side discovery is performed.
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @param {object} [options] - Runtime options
 * @param {object} [options.mcpConfig] - The `mcp` config record of named servers
 * @returns {Promise<object>} The resolved OAuth endpoints for the server
 */
export async function mcpEndpointsImpl(input, options = {}) {
	const { server } = input;
	const mcpConfig = options.mcpConfig || {};

	const serverConfig = mcpConfig[server];
	if (!serverConfig) {
		return { server, error: `MCP server '${server}' is not configured.` };
	}

	// Only http/sse servers have a URL to discover from.
	const serverUrl = serverConfig.url;
	if (!serverUrl) {
		return { server, error: `MCP server '${server}' has no URL to discover OAuth endpoints from.` };
	}

	// SSRF guard: the discovery URL must be within the configured server's
	// origin. Derive the origin from the server URL and validate the well-known
	// URL resolves to the same origin.
	const serverOrigin = new URL(serverUrl).origin;
	const discoveryUrl = new URL(OAUTH_AUTHORIZATION_SERVER_WELL_KNOWN, serverUrl);
	if (discoveryUrl.origin !== serverOrigin) {
		return {
			server,
			error: `Discovery URL '${discoveryUrl.href}' is outside the server origin '${serverOrigin}'.`,
		};
	}

	// Fetch RFC 8414 metadata, falling back to OIDC discovery.
	let discovery;
	try {
		discovery = await fetchDiscovery(discoveryUrl);
	} catch {
		// Fall back to OIDC discovery when the RFC 8414 endpoint is absent.
		const oidcUrl = new URL(OIDC_DISCOVERY_WELL_KNOWN, serverUrl);
		if (oidcUrl.origin !== serverOrigin) {
			return {
				server,
				error: `OIDC discovery URL '${oidcUrl.href}' is outside the server origin '${serverOrigin}'.`,
			};
		}
		try {
			discovery = await fetchDiscovery(oidcUrl);
		} catch (oidcErr) {
			return { server, error: `OAuth endpoint discovery failed: ${oidcErr.message}` };
		}
	}

	// Validate the response shape: both endpoints must be present and valid URLs.
	const authorizationEndpoint = discovery.authorization_endpoint;
	const tokenEndpoint = discovery.token_endpoint;
	if (!isHttpUrl(authorizationEndpoint) || !isHttpUrl(tokenEndpoint)) {
		return {
			server,
			error:
				"OAuth discovery response is missing or has invalid authorization_endpoint / token_endpoint.",
		};
	}

	return { server, authorizationEndpoint, tokenEndpoint };
}

/**
 * Fetch and parse a discovery document, throwing on non-OK responses or
 * malformed JSON.
 * @param {URL} url - The discovery URL to fetch.
 * @returns {Promise<object>} The parsed discovery document.
 */
async function fetchDiscovery(url) {
	const response = await fetch(url, { headers: { Accept: "application/json" } });
	if (!response.ok) {
		throw new Error(`Discovery request failed: ${response.status} ${response.statusText}`);
	}
	return response.json();
}

/**
 * Whether a value is a valid http(s) URL string.
 * @param {unknown} value - The value to check.
 * @returns {boolean} True when the value is a valid http(s) URL.
 */
function isHttpUrl(value) {
	if (typeof value !== "string" || value.length === 0) return false;
	try {
		const parsed = new URL(value);
		return parsed.protocol === "http:" || parsed.protocol === "https:";
	} catch {
		return false;
	}
}

/**
 * Orchestrate the OAuth lifecycle for a single named MCP server.
 *
 * Checks the token store, refreshes an expired token via the provider's
 * `refreshTokens`, and runs the SDK's OAuth lifecycle only when no valid token
 * remains. The SDK performs discovery, dynamic client registration, and PKCE,
 * then hands the fully-built authorization URL to the provider's
 * `redirectToAuthorization`, which captures it so it can be surfaced to the
 * user. Reuses the SDK's `auth` primitive rather than reimplementing the
 * OAuth lifecycle.
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @param {object} [options] - Runtime options
 * @param {object} [options.mcpProviders] - Map of server name to provider instance
 * @param {Function} [options.authFn] - The SDK `auth` function (defaults to `@modelcontextprotocol/client`'s `auth`)
 * @returns {Promise<object>} A structured report of the auth outcome
 */
export async function mcpAuthImpl(input, options = {}) {
	const { server, code } = input;
	const providers = options.mcpProviders || {};

	const provider = providers[server];
	if (!provider) {
		return { server, error: `No OAuth provider is available for MCP server '${server}'.` };
	}

	// Check the token store. If a valid token exists, no flow is needed.
	const tokens = provider.tokens?.();
	if (tokens?.access_token && !provider._isExpired?.()) {
		return { server, status: "authenticated", message: "A valid access token already exists." };
	}

	// Refresh an expired token when a refresh token is present.
	if (tokens?.refresh_token && provider._isExpired?.()) {
		const refreshed = await provider.refreshTokens();
		if (refreshed) {
			return { server, status: "authenticated", message: "Refreshed the expired access token." };
		}
	}

	// A flow may already be pending from a prior `auth` call. When the user has
	// completed the browser flow, the callback server has captured the
	// authorization code in the response store. Read it and exchange it for
	// tokens via the SDK's `auth` (which runs `fetchToken`). This is the missing
	// leg that previously left the flow permanently pending. The code may also
	// be supplied directly via tool input.
	const captured = readResponseStore();
	const exchangeCode = code || captured?.code;
	if (exchangeCode) {
		const authFn = options.authFn || sdkAuth;
		const result = await authFn(provider, {
			serverUrl: provider.options?.serverUrl,
			authorizationCode: exchangeCode,
		});
		if (result === "AUTHORIZED") {
			// Stop the callback server so `isAuthorizationPending()` returns false
			// and subsequent `auth` calls do not return a stale pending URL.
			await provider._stopCallbackServer?.();
			return {
				server,
				status: "authenticated",
				message: "Authorization code exchanged and tokens persisted.",
			};
		}
		return {
			server,
			status: "authorization-required",
			message: "The authorization code could not be exchanged for tokens.",
		};
	}

	// A flow may already be pending from a prior `auth` call. Re-running the
	// SDK's `auth` lifecycle would regenerate the PKCE challenge and invalidate
	// the code the user is about to paste, so reuse the existing authorization
	// URL instead of re-issuing it.
	if (provider.isAuthorizationPending?.()) {
		const pendingUrl = provider.authorizationUrl?.();
		startBackgroundPoll(provider, options);
		return {
			server,
			status: "authorization-required",
			message:
				"An authorization flow is already pending. Open the authorizationUrl in your browser to complete the flow.",
			...(pendingUrl ? { authorizationUrl: pendingUrl } : {}),
		};
	}

	// The SDK's `auth` requires a `serverUrl`. A provider on a server without a
	// URL (e.g., no `connection.url`) would throw inside the SDK, so guard here
	// and return a graceful error instead.
	if (!provider.options?.serverUrl) {
		return {
			server,
			status: "error",
			message: "MCP server has no URL to run the OAuth flow from.",
		};
	}

	// No valid token remains — run the SDK's OAuth lifecycle. This performs
	// discovery, dynamic client registration, and PKCE, then hands the fully
	// built authorization URL to the provider's `redirectToAuthorization`,
	// which captures it so it can be surfaced to the user.
	const authFn = options.authFn || sdkAuth;
	const result = await authFn(provider, { serverUrl: provider.options?.serverUrl });
	if (result === "AUTHORIZED") {
		return {
			server,
			status: "authenticated",
			message: "Authorization flow completed and tokens persisted.",
		};
	}

	const authorizationUrl = provider.authorizationUrl?.();
	// Start polling for the callback's code, like `pollForToken` for Copilot.
	startBackgroundPoll(provider, options);
	return {
		server,
		status: "authorization-required",
		message:
			"Authorization is required to complete the flow. Open the authorizationUrl in your browser to complete the flow.",
		...(authorizationUrl ? { authorizationUrl } : {}),
	};
}

/**
 * Derive and report the auth state for a single named MCP server from the
 * token store, reusing the `tokens` logic.
 *
 * Reports whether a token entry exists, whether the access token is valid, and
 * the resulting flow state (`authenticated` | `expired` | `no-token`).
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @param {object} [options] - Runtime options
 * @param {string} [options.tokenStorePath] - Path to the token store file (default: `memory/mcp_auth.json`)
 * @returns {Promise<object>} A structured report of the server's auth state
 */
export async function mcpStatusImpl(input, options = {}) {
	const { server } = input;
	const report = await mcpTokensImpl(input, options);

	let flowState;
	if (!report.present) {
		flowState = "no-token";
	} else if (report.valid) {
		flowState = "authenticated";
	} else {
		flowState = "expired";
	}

	return {
		server,
		present: report.present,
		valid: report.valid,
		flowState,
		hasRefreshToken: report.hasRefreshToken,
		expiresAt: report.expiresAt,
		expiresIn: report.expiresIn,
	};
}

/**
 * Dispatch a `mcp` tool invocation to the matching implementation.
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @param {object} [options] - Runtime options
 * @returns {Promise<object>} The action-specific result
 */
export async function mcpImpl(input, options = {}) {
	switch (input.action) {
		case "tokens":
			return mcpTokensImpl(input, options);
		case "endpoints":
			return mcpEndpointsImpl(input, options);
		case "auth":
			return mcpAuthImpl(input, options);
		case "status":
			return mcpStatusImpl(input, options);
		default:
			return mcpListImpl(input, options);
	}
}

/**
 * MCP tool that inspects configured MCP servers and their auth status.
 * Use `action: "list"` to enumerate configured servers and their discovered
 * tools, `action: "tokens"` to retrieve the access token and auth status for a
 * single named server from the persisted token store, `action: "endpoints"` to
 * discover and surface the OAuth endpoints for a server, `action: "auth"` to
 * run the OAuth lifecycle, or `action: "status"` to derive the auth state.
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @returns {Promise<object>} The action-specific result
 */
export const mcp = tool(mcpImpl, {
	name: "mcp",
	description:
		"Inspect the configured MCP servers and their auth status. Use action 'list' to enumerate configured servers from the mcp config key and list each server's runtime-discovered tools via the MCP adapter (accepts an optional server name filter). Use action 'tokens' to retrieve the access token and auth status for a single named server from the persisted token store (server is required). Use action 'endpoints' to discover and surface the OAuth endpoints for a server (server is required). Use action 'auth' to run the OAuth lifecycle for a server (server is required). When auth returns status 'authorization-required', it includes an authorizationUrl that must be echoed to the user so they can complete the flow in their browser. Use action 'status' to derive the auth state for a server (server is required).",
	schema: McpToolSchema,
});
